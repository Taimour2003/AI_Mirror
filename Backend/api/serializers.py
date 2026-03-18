from rest_framework import serializers
from django.contrib.auth.models import User


class RegisterSerializer(serializers.Serializer):
    """
    Serializer for user registration via Django auth_user table.
    Accepts email and password, generates username from email.
    """
    email = serializers.EmailField(
        required=True,
        help_text='Valid email address'
    )
    password = serializers.CharField(
        write_only=True,
        required=True,
        style={'input_type': 'password'},
        min_length=6,
        help_text='Password must be at least 6 characters.'
    )

    def validate_email(self, value):
        """Ensure email is unique"""
        if User.objects.filter(email=value).exists():
            raise serializers.ValidationError("This email is already registered.")
        return value.lower()

    def validate_password(self, value):
        """Keep password validation aligned with frontend flow."""
        if len(value) < 6:
            raise serializers.ValidationError(
                "Password must be at least 6 characters long."
            )
        return value

    def create(self, validated_data):
        """
        Create and return a new User instance.
        Generates username from email prefix, with fallback to UUID if needed.
        """
        email = validated_data['email']
        password = validated_data['password']
        
        # Generate username from email prefix
        username_base = email.split('@')[0]
        username = username_base
        
        # Ensure username is unique by appending UUID if needed
        counter = 0
        while User.objects.filter(username=username).exists():
            counter += 1
            username = f"{username_base}_{counter}"
        
        # Create user with Django's auth system
        user = User.objects.create_user(
            username=username,
            email=email,
            password=password,
            is_active=True
        )
        return user

    def to_representation(self, instance):
        """Return user data after creation"""
        return {
            'username': instance.username,
            'email': instance.email,
            'id': instance.id
        }
