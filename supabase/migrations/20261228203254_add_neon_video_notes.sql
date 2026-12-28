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

-- Permit video_note inserts only when the authenticated sender owns the private file path.
DROP POLICY IF EXISTS "Users send valid messages as themselves" ON public.messages;
CREATE POLICY "Users send valid messages as themselves" ON public.messages
FOR INSERT TO authenticated
WITH CHECK (
  sender_id = (SELECT auth.uid())
  AND sender_id <> recipient_id
  AND (
    (message_type = 'text' AND file_path IS NULL)
    OR (message_type IN ('image','file','audio','video_note') AND file_path IS NOT NULL AND split_part(file_path, '/', 1) = (SELECT auth.uid())::text)
    OR (message_type = 'sticker' AND file_path IS NULL AND body = ANY (ARRAY['❤️','😂','🔥','👍','😍','🎉','😎','🤝','💯','🥳']))
    OR (message_type = 'poll' AND file_path IS NULL AND body = 'Опрос')
  )
);
