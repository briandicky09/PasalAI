import hashlib
import hmac
import secrets
from functools import lru_cache

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

_password_hasher = PasswordHasher(
    time_cost=3,
    memory_cost=65536,
    parallelism=4,
)


def hash_password(plain_password: str) -> str:
    """Menghasilkan hash Argon2id untuk kata sandi pengguna."""
    return _password_hasher.hash(plain_password)


@lru_cache(maxsize=1)
def get_dummy_password_hash() -> str:
    """Hash Argon2id dummy untuk menjaga waktu verifikasi tetap konstan."""
    return hash_password("pasalai-constant-time-dummy-password-2026")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Memverifikasi kata sandi terhadap hash Argon2id."""
    try:
        return _password_hasher.verify(password_hash, plain_password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def generate_secure_token(num_bytes: int = 32) -> str:
    """Menghasilkan token acak kriptografis URL-safe."""
    return secrets.token_urlsafe(num_bytes)


def hash_token_sha256(raw_token: str) -> str:
    """Menghasilkan digest SHA-256 hex untuk penyimpanan token sesi/undangan/reset."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def constant_time_compare(left: str, right: str) -> bool:
    """Perbandingan string waktu konstan untuk mencegah timing side-channel."""
    return hmac.compare_digest(left.encode("utf-8"), right.encode("utf-8"))


def derive_csrf_token(secret_key: str, session_id: str, session_token_hash: str) -> str:
    """Menurunkan token CSRF deterministik terikat sesi menggunakan HMAC-SHA256."""
    msg = f"{session_id}:{session_token_hash}".encode()
    return hmac.new(secret_key.encode("utf-8"), msg, hashlib.sha256).hexdigest()
