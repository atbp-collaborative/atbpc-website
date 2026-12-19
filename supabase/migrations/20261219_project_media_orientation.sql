-- Older uploads may have no recorded dimensions. Unknown orientations stay NULL.
ALTER TABLE public.project_media ADD COLUMN IF NOT EXISTS orientation TEXT
    CHECK (orientation IS NULL OR (media_type = 'image' AND orientation IN ('portrait', 'landscape')));

-- These twelve images ship in supabase/seed-images/projects.
UPDATE public.project_media m
SET orientation = s.orientation
FROM (VALUES
  ('urban-living-1/urban-living-1-1.jpg', 'landscape'),
  ('urban-living-1/urban-living-1-2.jpg', 'landscape'),
  ('urban-living-1/urban-living-1-3.jpg', 'landscape'),
  ('urban-living-1/urban-living-1-5.jpg', 'landscape'),
  ('urban-living-2/urban-living-2-1.jpg', 'landscape'),
  ('urban-living-2/urban-living-2-3.jpg', 'portrait'),
  ('tiny-living-3/tiny-living-3-1.jpg', 'landscape'),
  ('tiny-living-3/tiny-living-3-3.jpg', 'landscape'),
  ('tiny-living-4/tiny-living-4-2.jpg', 'landscape'),
  ('tiny-living-4/tiny-living-4-6.jpg', 'landscape'),
  ('tiny-living-5/tiny-living-5-2.jpg', 'landscape'),
  ('Vacation%20Homes-6/Vacation%20Homes-6-2.jpg', 'landscape')
) AS s(path, orientation)
WHERE m.orientation IS NULL AND m.media_type = 'image'
  AND split_part(m.url, '/storage/v1/object/public/portfolio-media/projects/', 2) = s.path;
