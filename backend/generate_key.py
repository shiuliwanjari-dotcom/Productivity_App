# Generate in Python
import secrets
import base64

# For Flask SECRET_KEY
secret_key = secrets.token_urlsafe(32)
print(f"SECRET_KEY: {secret_key}")

# For JWT_SECRET_KEY  
jwt_key = secrets.token_urlsafe(32)
print(f"JWT_SECRET_KEY: {jwt_key}")