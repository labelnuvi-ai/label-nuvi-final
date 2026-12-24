-- Create public.cms_content table used by src/hooks/useCMS.ts and src/app/admin/cms/page.tsx
-- Do not run automatically; review and execute in Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS public.cms_content (
  id TEXT PRIMARY KEY,
  hero_title TEXT,
  hero_subtitle TEXT,
  hero_badge TEXT,
  hero_cta_text TEXT,
  hero_cta_link TEXT,
  announcement_bar TEXT,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Enable Row Level Security
ALTER TABLE public.cms_content ENABLE ROW LEVEL SECURITY;

-- Policies: public read, writes only if public.is_admin()
DROP POLICY IF EXISTS "Public read cms_content" ON public.cms_content;
CREATE POLICY "Public read cms_content"
  ON public.cms_content
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admin insert cms_content" ON public.cms_content;
CREATE POLICY "Admin insert cms_content"
  ON public.cms_content
  FOR INSERT
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin update cms_content" ON public.cms_content;
CREATE POLICY "Admin update cms_content"
  ON public.cms_content
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin delete cms_content" ON public.cms_content;
CREATE POLICY "Admin delete cms_content"
  ON public.cms_content
  FOR DELETE
  USING (public.is_admin());

-- Grants: select for anon & authenticated, writes for authenticated (RLS limits writes to admins)
GRANT SELECT ON public.cms_content TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.cms_content TO authenticated;
