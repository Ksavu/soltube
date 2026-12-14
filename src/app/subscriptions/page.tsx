'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { Video, VIDEO_SELECT } from '@/lib/data';
import { Grid } from '@/components/VideoCard';
import { Head, NeedAuth } from '@/components/Page';
import { useAuth } from '@/components/Providers';

export default function Subs() {
  const { user } = useAuth();
  const [list, setList] = useState<Video[] | null>(null);
  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: s } = await sb().from('subscriptions').select('channel_id').eq('subscriber_id', user.id);
      const ids = (s || []).map((r) => r.channel_id);
      if (!ids.length) return setList([]);
      const { data } = await sb().from('videos').select(VIDEO_SELECT).in('creator_id', ids).order('created_at', { ascending: false }).limit(60);
      setList((data as Video[]) || []);
    })();
  }, [user]);
  return <><Head title="Subscriptions" sub="Latest from channels you follow." /><NeedAuth what="your subscriptions"><Grid list={list} empty="Subscribe to channels and their new videos show up here." /></NeedAuth></>;
}
