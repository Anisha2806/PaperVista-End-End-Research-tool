import os
from dotenv import load_dotenv
import firebase_admin
from firebase_admin import credentials, auth

load_dotenv()

def init_firebase():
    firebase_cred = {
        "type": os.getenv("FIREBASE_TYPE"),
        "project_id": os.getenv("FIREBASE_PROJECT_ID"),
        "private_key_id": os.getenv("FIREBASE_PRIVATE_KEY_ID"),
        "private_key": os.getenv("FIREBASE_PRIVATE_KEY").replace("\\n", "\n"),
        "client_email": os.getenv("FIREBASE_CLIENT_EMAIL"),
        "client_id": os.getenv("FIREBASE_CLIENT_ID"),
        "auth_uri": os.getenv("FIREBASE_AUTH_URI"),
        "token_uri": os.getenv("FIREBASE_TOKEN_URI"),
        "auth_provider_x509_cert_url": os.getenv("FIREBASE_AUTH_PROVIDER_X509_CERT_URL"),
        "client_x509_cert_url": os.getenv("FIREBASE_CLIENT_X509_CERT_URL"),
        "universe_domain": os.getenv("FIREBASE_UNIVERSE_DOMAIN"),
    }

    cred = credentials.Certificate(firebase_cred)

    if not firebase_admin._apps:
        firebase_admin.initialize_app(cred)

    return firebase_admin.get_app()


# Initialize Firebase app
firebase_app = init_firebase()

# Check if uid is on firebase auth
def verify_firebase_uid(uid: str) -> bool:
    try:
        user = auth.get_user(uid)
        return user is not None
    except firebase_admin.exceptions.FirebaseError:
        return False
