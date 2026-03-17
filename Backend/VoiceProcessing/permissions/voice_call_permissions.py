"""
Permissions for voice call WebSocket connections.
Contains authentication and authorization logic.
"""

from typing import Optional, Dict, Any
from channels.db import database_sync_to_async


class VoiceCallPermission:
    """Permission handler for voice call WebSocket connections"""

    @staticmethod
    async def check_connection_permission(scope: Dict[str, Any]) -> bool:
        """
        Check if connection is allowed

        Args:
            scope: WebSocket connection scope

        Returns:
            True if allowed, False otherwise
        """
        # For now, allow all connections
        # TODO: Add authentication logic based on user/session
        return True

    @staticmethod
    async def check_user_authenticated(scope: Dict[str, Any]) -> bool:
        """
        Check if user is authenticated

        Args:
            scope: WebSocket connection scope

        Returns:
            True if authenticated, False otherwise
        """
        user = scope.get("user")

        if not user:
            return False

        # Check if user is authenticated
        if hasattr(user, "is_authenticated"):
            return user.is_authenticated

        return False

    @staticmethod
    async def get_user_from_scope(scope: Dict[str, Any]) -> Optional[Any]:
        """
        Extract user from WebSocket scope

        Args:
            scope: WebSocket connection scope

        Returns:
            User object or None
        """
        return scope.get("user")

    @staticmethod
    def check_room_access(user: Any, room_name: str) -> bool:
        """
        Check if user has access to specific room

        Args:
            user: User object
            room_name: Room name to check access for

        Returns:
            True if allowed, False otherwise
        """
        # For now, allow access to all rooms
        # TODO: Implement room-based access control
        return True

    @staticmethod
    @database_sync_to_async
    def check_user_quota(user: Any) -> bool:
        """
        Check if user has remaining quota for voice calls

        Args:
            user: User object

        Returns:
            True if has quota, False otherwise
        """
        # For now, allow unlimited calls
        # TODO: Implement quota/rate limiting logic
        return True


class VoiceCallRateLimiter:
    """Rate limiter for voice call operations"""

    def __init__(self):
        """Initialize rate limiter"""
        self.call_counts: Dict[str, int] = {}
        self.last_reset: Dict[str, float] = {}

    def check_rate_limit(
        self, user_id: str, max_calls: int = 100, window_seconds: int = 3600
    ) -> bool:
        """
        Check if user is within rate limits

        Args:
            user_id: User identifier
            max_calls: Maximum calls allowed in window
            window_seconds: Time window in seconds

        Returns:
            True if within limit, False otherwise
        """
        import time

        current_time = time.time()

        # Reset counter if window expired
        if user_id in self.last_reset:
            if current_time - self.last_reset[user_id] > window_seconds:
                self.call_counts[user_id] = 0
                self.last_reset[user_id] = current_time
        else:
            self.last_reset[user_id] = current_time
            self.call_counts[user_id] = 0

        # Check if within limit
        if self.call_counts.get(user_id, 0) >= max_calls:
            return False

        # Increment counter
        self.call_counts[user_id] = self.call_counts.get(user_id, 0) + 1
        return True

    def reset_user_limit(self, user_id: str) -> None:
        """
        Reset rate limit for user

        Args:
            user_id: User identifier
        """
        if user_id in self.call_counts:
            del self.call_counts[user_id]
        if user_id in self.last_reset:
            del self.last_reset[user_id]


class VoiceCallSecurityValidator:
    """Security validation for voice call operations"""

    @staticmethod
    def validate_room_name(room_name: str) -> bool:
        """
        Validate room name format and content

        Args:
            room_name: Room name to validate

        Returns:
            True if valid, False otherwise
        """
        if not room_name:
            return False

        # Check length
        if len(room_name) > 100:
            return False

        # Check for invalid characters (allow alphanumeric, dash, underscore)
        import re

        pattern = r"^[a-zA-Z0-9_-]+$"
        if not re.match(pattern, room_name):
            return False

        return True

    @staticmethod
    def sanitize_room_name(room_name: str) -> str:
        """
        Sanitize room name by removing invalid characters

        Args:
            room_name: Room name to sanitize

        Returns:
            Sanitized room name
        """
        import re

        # Keep only alphanumeric, dash, and underscore
        sanitized = re.sub(r"[^a-zA-Z0-9_-]", "", room_name)
        # Limit length
        return sanitized[:100]

    @staticmethod
    def check_malicious_content(content: str) -> bool:
        """
        Check for potentially malicious content

        Args:
            content: Content to check

        Returns:
            True if safe, False if potentially malicious
        """
        if not content:
            return True

        # Check for common injection patterns
        malicious_patterns = [
            "<script",
            "javascript:",
            "onerror=",
            "onclick=",
            "../",
            "..\\",
            "eval(",
            "exec(",
        ]

        content_lower = content.lower()
        for pattern in malicious_patterns:
            if pattern in content_lower:
                return False

        return True
