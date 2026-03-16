from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from django.db import connection


class UpdateProfileView(APIView):
    """Update user profile (display_name, avatar_id) in Supabase."""
    permission_classes = [IsAuthenticated]
    
    def post(self, request):
        try:
            user_id = request.user.id
            display_name = request.data.get("display_name", "")
            avatar_id = request.data.get("avatar_id", None)
            
            if not display_name.strip():
                return Response(
                    {"error": "Display name is required"},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO public.profiles (user_id, display_name, avatar_id)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (user_id) DO UPDATE
                    SET display_name = %s, avatar_id = %s
                    """,
                    [user_id, display_name, avatar_id, display_name, avatar_id]
                )
            
            return Response(
                {"message": "Profile updated", "display_name": display_name},
                status=status.HTTP_200_OK
            )
        
        except Exception as e:
            return Response(
                {"error": str(e)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
