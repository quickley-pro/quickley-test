-- Add new fields to jobs table for the enhanced request form
ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS schedule_pref text,
  ADD COLUMN IF NOT EXISTS photo_url text;

-- Create a public storage bucket for job photos
INSERT INTO storage.buckets (id, name, public)
VALUES ('job-photos', 'job-photos', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies: customers upload to their own folder; photos publicly readable
DROP POLICY IF EXISTS "Job photos are publicly viewable" ON storage.objects;
CREATE POLICY "Job photos are publicly viewable"
ON storage.objects FOR SELECT
USING (bucket_id = 'job-photos');

DROP POLICY IF EXISTS "Authenticated users can upload their own job photos" ON storage.objects;
CREATE POLICY "Authenticated users can upload their own job photos"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'job-photos'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Users can update their own job photos" ON storage.objects;
CREATE POLICY "Users can update their own job photos"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'job-photos'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

DROP POLICY IF EXISTS "Users can delete their own job photos" ON storage.objects;
CREATE POLICY "Users can delete their own job photos"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'job-photos'
  AND auth.uid()::text = (storage.foldername(name))[1]
);