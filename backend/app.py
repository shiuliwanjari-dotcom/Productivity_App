from flask import Flask, request, jsonify
from flask_cors import CORS
from flask_jwt_extended import JWTManager, create_access_token, jwt_required, get_jwt_identity
from flask_bcrypt import Bcrypt
from flask_sqlalchemy import SQLAlchemy
from datetime import datetime, timedelta, timezone
from dotenv import load_dotenv
import json
import traceback
import random
import os

# Load environment variables from .env file
load_dotenv()

# Try importing Groq
try:
    from groq import Groq
    GROQ_AVAILABLE = True
except ImportError:
    GROQ_AVAILABLE = False
    Groq = None

app = Flask(__name__)

# ============================================
# CONFIGURATION
# ============================================
app.config['SECRET_KEY'] = os.getenv('SECRET_KEY')
app.config['JWT_SECRET_KEY'] = os.getenv('JWT_SECRET_KEY')
app.config['SQLALCHEMY_DATABASE_URI'] = os.getenv('DATABASE_URL', 'sqlite:///productivity.db')
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['JWT_ACCESS_TOKEN_EXPIRES'] = timedelta(days=1)
app.config['JWT_TOKEN_LOCATION'] = ['headers']
app.config['JWT_HEADER_NAME'] = 'Authorization'
app.config['JWT_HEADER_TYPE'] = 'Bearer'

# Enable CORS
CORS(app, origins=["*"], supports_credentials=True, allow_headers=["Authorization", "Content-Type"])

# Initialize extensions
jwt = JWTManager(app)
bcrypt = Bcrypt(app)
db = SQLAlchemy(app)

# ============================================
# GROQ API KEY - Loaded from .env
# ============================================
GROQ_API_KEY = os.getenv('GROQ_API_KEY')

# Initialize Groq client
groq_client = None
if GROQ_AVAILABLE and GROQ_API_KEY:
    try:
        groq_client = Groq(api_key=GROQ_API_KEY)
        print("[OK] Groq configured successfully!")
    except Exception as e:
        print(f"[WARNING] Groq init failed: {e}")
else:
    print("[INFO] Groq not configured. Using mock responses.")

# ============================================
# DATABASE MODELS
# ============================================
class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False)
    password = db.Column(db.String(200), nullable=False)
    profile_complete = db.Column(db.Boolean, default=False)
    stats = db.Column(db.Text, default='{"points": 0, "tasks_completed": 0, "streak": 0}')
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

class Profile(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    full_name = db.Column(db.String(100))
    bio = db.Column(db.Text)
    interests = db.Column(db.Text, default='[]')

class Task(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    title = db.Column(db.String(200), nullable=False)
    description = db.Column(db.Text)
    completed = db.Column(db.Boolean, default=False)
    priority = db.Column(db.Integer, default=1)
    category = db.Column(db.String(50), default='general')
    due_date = db.Column(db.DateTime)
    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

class ChatHistory(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    message = db.Column(db.Text, nullable=False)
    response = db.Column(db.Text, nullable=False)
    timestamp = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))

# Create tables
with app.app_context():
    db.create_all()
    print("[OK] Database ready")

# ============================================
# HELPER FUNCTIONS
# ============================================
def get_user_stats(user_id):
    user = db.session.get(User, int(user_id))
    if not user:
        return {}
    return json.loads(user.stats)

def update_user_stats(user_id, **kwargs):
    user = db.session.get(User, int(user_id))
    if not user:
        return
    stats = json.loads(user.stats)
    stats.update(kwargs)
    user.stats = json.dumps(stats)
    db.session.commit()

def save_chat_history(user_id, message, response):
    try:
        chat = ChatHistory(
            user_id=int(user_id),
            message=message,
            response=response,
            timestamp=datetime.now(timezone.utc)
        )
        db.session.add(chat)
        db.session.commit()
    except Exception as e:
        print(f"Error saving chat: {e}")

# ============================================
# ROOT & HEALTH ROUTES
# ============================================
@app.route('/', methods=['GET'])
def root():
    return jsonify({
        'name': 'Productivity AI API',
        'version': '1.0.0',
        'status': 'running',
        'ai_available': bool(groq_client is not None)
    })

@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({'status': 'ok'})

# ============================================
# AUTHENTICATION ROUTES
# ============================================
@app.route('/api/signup', methods=['POST'])
def signup():
    try:
        data = request.json
        username = data.get('username')
        email = data.get('email')
        password = data.get('password')
        
        if not username or not email or not password:
            return jsonify({'error': 'All fields required'}), 400
        
        if User.query.filter_by(email=email).first():
            return jsonify({'error': 'Email already exists'}), 400
        
        if User.query.filter_by(username=username).first():
            return jsonify({'error': 'Username already taken'}), 400
        
        hashed = bcrypt.generate_password_hash(password).decode('utf-8')
        user = User(username=username, email=email, password=hashed)
        db.session.add(user)
        db.session.commit()
        
        profile = Profile(user_id=user.id, full_name=username)
        db.session.add(profile)
        db.session.commit()
        
        token = create_access_token(identity=str(user.id))
        
        return jsonify({
            'access_token': token,
            'user': {
                'id': user.id,
                'username': user.username,
                'email': user.email,
                'profile_complete': user.profile_complete
            }
        }), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/login', methods=['POST'])
def login():
    try:
        data = request.json
        email = data.get('email')
        password = data.get('password')
        
        if not email or not password:
            return jsonify({'error': 'Email and password required'}), 400
        
        user = User.query.filter_by(email=email).first()
        if not user:
            return jsonify({'error': 'Invalid credentials'}), 401
        
        if not bcrypt.check_password_hash(user.password, password):
            return jsonify({'error': 'Invalid credentials'}), 401
        
        token = create_access_token(identity=str(user.id))
        
        return jsonify({
            'access_token': token,
            'user': {
                'id': user.id,
                'username': user.username,
                'email': user.email,
                'profile_complete': user.profile_complete
            }
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/verify-token', methods=['GET'])
@jwt_required()
def verify_token():
    try:
        user_id = get_jwt_identity()
        user = db.session.get(User, int(user_id))
        if not user:
            return jsonify({'valid': False}), 401
        return jsonify({'valid': True, 'user_id': user_id})
    except Exception as e:
        return jsonify({'valid': False, 'error': str(e)}), 401

# ============================================
# PROFILE ROUTES
# ============================================
@app.route('/api/profile', methods=['GET'])
@jwt_required()
def get_profile():
    try:
        user_id = get_jwt_identity()
        user = db.session.get(User, int(user_id))
        if not user:
            return jsonify({'error': 'User not found'}), 404
        
        profile = Profile.query.filter_by(user_id=user.id).first()
        
        if not profile:
            return jsonify({
                'full_name': user.username,
                'bio': '',
                'interests': []
            })
        
        interests = json.loads(profile.interests) if profile.interests else []
        
        return jsonify({
            'full_name': profile.full_name or user.username,
            'bio': profile.bio or '',
            'interests': interests
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/profile', methods=['PUT'])
@jwt_required()
def update_profile():
    try:
        user_id = get_jwt_identity()
        data = request.json
        
        user = db.session.get(User, int(user_id))
        if not user:
            return jsonify({'error': 'User not found'}), 404
        
        profile = Profile.query.filter_by(user_id=user.id).first()
        if not profile:
            profile = Profile(user_id=user.id)
            db.session.add(profile)
        
        if 'full_name' in data:
            profile.full_name = data['full_name']
        if 'bio' in data:
            profile.bio = data['bio']
        if 'interests' in data:
            profile.interests = json.dumps(data['interests'])
        
        user.profile_complete = True
        db.session.commit()
        
        return jsonify({
            'message': 'Profile updated successfully',
            'profile': {
                'full_name': profile.full_name,
                'bio': profile.bio,
                'interests': json.loads(profile.interests) if profile.interests else []
            }
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ============================================
# TASK ROUTES
# ============================================
@app.route('/api/tasks', methods=['GET'])
@jwt_required()
def get_tasks():
    try:
        user_id = get_jwt_identity()
        tasks = Task.query.filter_by(user_id=int(user_id)).order_by(Task.priority.desc()).all()
        
        return jsonify([{
            'id': t.id,
            'title': t.title,
            'description': t.description,
            'completed': t.completed,
            'priority': t.priority,
            'category': t.category,
            'due_date': t.due_date.isoformat() if t.due_date else None,
            'created_at': t.created_at.isoformat()
        } for t in tasks])
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/tasks', methods=['POST'])
@jwt_required()
def create_task():
    try:
        user_id = get_jwt_identity()
        data = request.json
        
        if not data.get('title'):
            return jsonify({'error': 'Title is required'}), 400
        
        task = Task(
            user_id=int(user_id),
            title=data.get('title'),
            description=data.get('description', ''),
            priority=data.get('priority', 1),
            category=data.get('category', 'general')
        )
        
        if data.get('due_date'):
            task.due_date = datetime.fromisoformat(data['due_date'])
        
        db.session.add(task)
        db.session.commit()
        
        return jsonify({
            'id': task.id,
            'title': task.title,
            'description': task.description,
            'completed': task.completed,
            'priority': task.priority,
            'category': task.category,
            'due_date': task.due_date.isoformat() if task.due_date else None,
            'created_at': task.created_at.isoformat()
        }), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/tasks/<int:task_id>', methods=['PUT'])
@jwt_required()
def update_task(task_id):
    try:
        user_id = get_jwt_identity()
        task = Task.query.filter_by(id=task_id, user_id=int(user_id)).first()
        
        if not task:
            return jsonify({'error': 'Task not found'}), 404
        
        data = request.json
        
        if 'title' in data:
            task.title = data['title']
        if 'description' in data:
            task.description = data['description']
        if 'completed' in data:
            if data['completed'] and not task.completed:
                update_user_stats(user_id, tasks_completed=1)
            task.completed = data['completed']
        if 'priority' in data:
            task.priority = data['priority']
        if 'category' in data:
            task.category = data['category']
        if 'due_date' in data and data['due_date']:
            task.due_date = datetime.fromisoformat(data['due_date'])
        
        db.session.commit()
        
        return jsonify({'message': 'Task updated successfully'})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/tasks/<int:task_id>', methods=['DELETE'])
@jwt_required()
def delete_task(task_id):
    try:
        user_id = get_jwt_identity()
        task = Task.query.filter_by(id=task_id, user_id=int(user_id)).first()
        
        if not task:
            return jsonify({'error': 'Task not found'}), 404
        
        db.session.delete(task)
        db.session.commit()
        
        return jsonify({'message': 'Task deleted successfully'})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ============================================
# STATS ROUTE
# ============================================
@app.route('/api/stats', methods=['GET'])
@jwt_required()
def get_stats():
    try:
        user_id = get_jwt_identity()
        user = db.session.get(User, int(user_id))
        if not user:
            return jsonify({})
        return jsonify(json.loads(user.stats))
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ============================================
# GAMIFICATION ROUTE
# ============================================
@app.route('/api/gamification/stats', methods=['GET'])
@jwt_required()
def gamification_stats():
    try:
        user_id = get_jwt_identity()
        user = db.session.get(User, int(user_id))
        stats = json.loads(user.stats) if user else {}
        
        points = stats.get('points', 0)
        level = points // 100 + 1
        next_level_points = level * 100
        
        badges = []
        tasks_completed = stats.get('tasks_completed', 0)
        streak = stats.get('streak', 0)
        
        if tasks_completed >= 50:
            badges.append({'name': 'Task Master', 'icon': 'Trophy'})
        if tasks_completed >= 25:
            badges.append({'name': 'Dedicated Worker', 'icon': 'Star'})
        if tasks_completed >= 10:
            badges.append({'name': 'Productivity Starter', 'icon': 'Rocket'})
        if streak >= 7:
            badges.append({'name': 'Streak Warrior', 'icon': 'Fire'})
        
        return jsonify({
            'level': level,
            'points': points,
            'next_level_points': next_level_points,
            'streak': streak,
            'tasks_completed': tasks_completed,
            'badges': badges
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ============================================
# AI CHAT ROUTE - Using Groq with fallback
# ============================================
@app.route('/api/chat', methods=['POST'])
@jwt_required()
def chat():
    try:
        user_id = get_jwt_identity()
        data = request.json
        message = data.get('message', '')
        
        if not message:
            return jsonify({'error': 'Message is required'}), 400
        
        # Try Groq if available
        if groq_client is not None:
            try:
                return chat_with_groq(message, user_id)
            except Exception as e:
                print(f"Groq error: {e}")
                # Fall through to mock
        
        # Use mock response
        return chat_mock(message, user_id)
        
    except Exception as e:
        print(f"Chat error: {e}")
        traceback.print_exc()
        return jsonify({'error': str(e)}), 500

def chat_with_groq(message, user_id):
    """Chat with Groq API using a supported model"""
    try:
        # Get user context
        user = db.session.get(User, int(user_id))
        profile = Profile.query.filter_by(user_id=user.id).first()
        
        interests = json.loads(profile.interests) if profile and profile.interests else []
        interests_text = ', '.join(interests) if interests else 'Not specified'
        
        system_prompt = f"""You are a helpful AI productivity assistant.
User: {user.username}
Interests: {interests_text}
Bio: {profile.bio if profile else 'Not specified'}

Provide concise, practical productivity advice.
"""
        
        # Using the recommended model (tested and working)
        chat_completion = groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": message}
            ],
            max_tokens=500,
            temperature=0.7
        )
        
        ai_response = chat_completion.choices[0].message.content
        print("Used Groq API (llama-3.3-70b-versatile)")
        
        save_chat_history(user_id, message, ai_response)
        return jsonify({'response': ai_response})
        
    except Exception as e:
        print(f"Groq error: {e}")
        traceback.print_exc()
        # Fallback to mock
        return chat_mock(message, user_id)

def chat_mock(message, user_id):
    """Fallback mock response when Groq is not available"""
    responses = [
        f"I understand you're asking about '{message}'. Try breaking it down into smaller steps.",
        f"Great question! For '{message}', I'd recommend prioritizing and tackling one thing at a time.",
        f"Regarding '{message}': Consider using the Pomodoro technique - 25 minutes focused work, 5 minute break.",
        f"Thanks for asking about '{message}'. Start with the task that has the highest impact first."
    ]
    ai_response = random.choice(responses)
    save_chat_history(user_id, message, ai_response)
    return jsonify({'response': ai_response})

# ============================================
# CHAT HISTORY ROUTE
# ============================================
@app.route('/api/chat/history', methods=['GET'])
@jwt_required()
def get_chat_history():
    try:
        user_id = get_jwt_identity()
        chats = ChatHistory.query.filter_by(
            user_id=int(user_id)
        ).order_by(ChatHistory.timestamp.desc()).limit(50).all()
        
        return jsonify([{
            'id': c.id,
            'message': c.message,
            'response': c.response,
            'timestamp': c.timestamp.isoformat()
        } for c in reversed(chats)])
    except Exception as e:
        return jsonify([])

# ============================================
# ANALYTICS ROUTE
# ============================================
@app.route('/api/analytics/productivity', methods=['POST'])
@jwt_required()
def analytics():
    try:
        user_id = get_jwt_identity()
        data = request.json
        
        start_date = datetime.fromisoformat(data.get('start_date')) if data.get('start_date') else None
        end_date = datetime.fromisoformat(data.get('end_date')) if data.get('end_date') else None
        
        query = Task.query.filter_by(user_id=int(user_id))
        if start_date:
            query = query.filter(Task.created_at >= start_date)
        if end_date:
            query = query.filter(Task.created_at <= end_date)
        
        tasks = query.all()
        completed = [t for t in tasks if t.completed]
        total = len(tasks)
        completed_count = len(completed)
        
        completion_rate = (completed_count / total * 100) if total > 0 else 0
        
        # Daily stats
        daily_stats = {}
        for task in tasks:
            date_key = task.created_at.strftime('%Y-%m-%d')
            if date_key not in daily_stats:
                daily_stats[date_key] = {'total': 0, 'completed': 0}
            daily_stats[date_key]['total'] += 1
            if task.completed:
                daily_stats[date_key]['completed'] += 1
        
        return jsonify({
            'completion_rate': completion_rate,
            'total_tasks': total,
            'completed_tasks': completed_count,
            'daily_stats': daily_stats,
            'productivity_score': completion_rate,
            'insights': [
                f'You have completed {completed_count} out of {total} tasks.',
                'Keep up the good work!',
                'Try to complete one task at a time for better focus.'
            ]
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# ============================================
# MAIN
# ============================================
if __name__ == '__main__':
    print("=" * 50)
    print("Productivity AI Backend")
    print("=" * 50)
    print("Server running on: http://localhost:5000")
    print("=" * 50)
    
    if groq_client is not None:
        print("AI Provider: Groq (Available)")
    else:
        print("AI Provider: Mock (No API key configured)")
    
    print("=" * 50)
    app.run(debug=True, port=5000, host='0.0.0.0')