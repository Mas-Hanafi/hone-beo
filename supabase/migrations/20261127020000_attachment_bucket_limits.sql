-- Storage limits enforced by Supabase Storage itself, not only by the upload form.
-- Attachments: 10 MB, common document and image types. Logos: 800 KB, raster images only
-- (an SVG logo could carry script when its signed URL is opened directly).
update storage.buckets
set file_size_limit = 10 * 1024 * 1024,
    allowed_mime_types = array[
      'application/pdf', 'image/png', 'image/jpeg', 'image/webp',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword', 'text/csv'
    ]
where id = 'beo-attachments';

update storage.buckets
set file_size_limit = 800 * 1024,
    allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
where id = 'property-logos';
