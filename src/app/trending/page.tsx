'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { Video, VIDEO_SELECT } from '@/lib/data';
import { Grid } from '@/components/VideoCard';
import { Head } from '@/components/Page';

export default function Trending() {
  const [list, setList] = useState<Video[] | null>(null);
  useEffect(() => {
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    sb().from('videos').select(VIDEO_SELECT).gte('created_at', since).order('views', { ascending: false }).limit(48)
      .then(({ data }) => setList((data as Video[]) || []));
  }, []);
  return <><Head title="Trending" sub="Most watched in the last 30 days." /><Grid list={list} /></>;
}
