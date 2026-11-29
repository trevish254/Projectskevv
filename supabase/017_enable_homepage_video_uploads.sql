-- Allow homepage videos as well as images in the public media bucket.
-- Run this in the Supabase SQL Editor after migration 012.

update storage.buckets
set file_size_limit = 104857600,
    allowed_mime_types = array[
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
      'image/avif',
      'video/mp4',
      'video/webm'
    ]
where id = 'projectskevv-media';
