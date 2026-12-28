-- Add circular video notes to NEON messages and private chat storage.
ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_message_type_check;
ALTER TABLE public.messages ADD CONSTRAINT messages_message_type_check
  CHECK (message_type IN ('text','image','file','audio','sticker','poll','video_note'));
UPDATE storage.buckets
SET allowed_mime_types = ARRAY(
  SELECT DISTINCT mime_type
  FROM unnest(
    COALESCE(allowed_mime_types, ARRAY[]::text[]) || ARRAY['video/mp4','video/webm']::text[]
  ) AS mime_type
)
WHERE id = 'neon-chat-files';
