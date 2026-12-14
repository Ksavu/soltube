'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { Video, VIDEO_SELECT } from '@/lib/data';
import { Grid } from '@/components/VideoCard';
import { Head, NeedAuth } from '@/components/Page';
import { useAuth } from '@/components/Providers';

export default function Page() {
  const { user } = useAuth();
  const [list, setList] = useState<Video[] | null>(null);
  useEffect(() => {
    if (!user) return;
    sb().from('history').select(`video:videos(${VIDEO_SELECT})`).eq('user_id', user.id).order('watched_at', { ascending: false }).limit(100)
      .then(({ data }) => setList(((data || []) as any[]).map((r) => r.video).filter(Boolean)));
  }, [user]);
  return <><Head title="History" sub="Videos you have watched." /><NeedAuth what="this list"><Grid list={list} empty="Nothing here yet." /></NeedAuth></>;
}
