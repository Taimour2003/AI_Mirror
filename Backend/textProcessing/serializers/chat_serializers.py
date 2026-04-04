from rest_framework import serializers


class EmotionAnalysisRequestSerializer(serializers.Serializer):
    session_id = serializers.UUIDField(required=False)
    input_type = serializers.ChoiceField(
        choices=["text", "voice", "video"],
        default="text",
        required=False,
    )
    content = serializers.CharField(required=False, allow_blank=True)
    text = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        content = (attrs.get("content") or attrs.get("text") or "").strip()
        if not content:
            raise serializers.ValidationError("Text is required")
        if len(content) > 5000:
            raise serializers.ValidationError("Text is too long")
        return attrs


class SessionEndRequestSerializer(serializers.Serializer):
    session_id = serializers.UUIDField(required=True)
