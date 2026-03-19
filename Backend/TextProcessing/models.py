import uuid
from django.db import models


class Session(models.Model):
	SESSION_TYPE_CHOICES = (
		("text", "Text"),
		("voice", "Voice"),
		("video", "Video"),
	)

	id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
	user_id = models.IntegerField(db_column="user_id")
	session_type = models.CharField(max_length=10, choices=SESSION_TYPE_CHOICES, default="text")
	started_at = models.DateTimeField(auto_now_add=True)
	ended_at = models.DateTimeField(null=True, blank=True)

	class Meta:
		db_table = "sessions"
		ordering = ["-started_at"]
		managed = False


class Message(models.Model):
	ROLE_CHOICES = (
		("user", "User"),
		("assistant", "Assistant"),
	)

	INPUT_TYPE_CHOICES = (
		("text", "Text"),
		("voice", "Voice"),
		("video", "Video"),
	)

	id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
	session = models.ForeignKey(Session, on_delete=models.CASCADE, related_name="messages")
	user_id = models.IntegerField(db_column="user_id")
	role = models.CharField(max_length=20, choices=ROLE_CHOICES)
	input_type = models.CharField(max_length=20, choices=INPUT_TYPE_CHOICES, default="text")
	content = models.TextField()
	emotion_primary = models.CharField(max_length=100, null=True, blank=True)
	emotion_scores = models.JSONField(null=True, blank=True)
	rag_used = models.BooleanField(default=False)
	is_summarized = models.BooleanField(default=False)
	metadata = models.JSONField(default=dict, blank=True)
	created_at = models.DateTimeField(auto_now_add=True)

	class Meta:
		db_table = "messages"
		ordering = ["created_at", "id"]
		managed = False


class SessionSummary(models.Model):
	id = models.BigAutoField(primary_key=True)
	session = models.OneToOneField(Session, on_delete=models.CASCADE, related_name="summary")
	user_id = models.IntegerField(db_column="user_id")
	summary = models.TextField()
	dominant_emotion = models.CharField(max_length=100)
	emotion_summary = models.JSONField(default=dict)
	embedded = models.BooleanField(default=False)
	created_at = models.DateTimeField(auto_now_add=True)

	class Meta:
		db_table = "session_summaries"
		ordering = ["-created_at"]
