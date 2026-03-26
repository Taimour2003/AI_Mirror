import redis
try:
    r = redis.Redis(host='127.0.0.1', port=6379, socket_connect_timeout=2)
    r.ping()
    print("✅ Redis is running!")
except Exception as e:
    print(f"❌ Redis error: {e}")
