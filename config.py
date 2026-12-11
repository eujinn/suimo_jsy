import os

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "AIzaSyAv4aPmy3FjxneqyWy4xqVNCrMUQsLJvms")
SUPABASE_URL = os.environ.get("SUPABASE_URL", "https://ypayfpjmtstgupzlqjen.supabase.co")
SUPABASE_KEY = os.environ.get("SUPABASE_KEY", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlwYXlmcGptdHN0Z3VwemxxamVuIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1NzI1OTA2NSwiZXhwIjoyMDcyODM1MDY1fQ.kXlZK8zbEuEzJ_WKXUNOfbbv3Y9RM4r3TTc6tVdNOTg")
EMBEDDING_MODEL = os.environ.get("EMBEDDING_MODEL", "gemini-embedding-001")