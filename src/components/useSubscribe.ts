'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { useAuth, useToast } from './Providers';

export function useSubscribe(channelId?: string) {
  const { user } = useAuth();
  const toast = useToast();
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!user || !channelId) return setOn(false);
    sb().from('subscriptions').select('channel_id').eq('subscriber_id', user.id).eq('channel_id', channelId).maybeSingle().then(({ data }) => setOn(!!data));
  }, [user, channelId]);
  const toggle = async () => {
    if (!user) return toast('Sign in to subscribe');
    if (!channelId || channelId === user.id) return;
    setOn(!on);
    const t = sb().from('subscriptions');
    const { error } = on ? await t.delete().eq('subscriber_id', user.id).eq('channel_id', channelId) : await t.insert({ subscriber_id: user.id, channel_id: channelId });
    if (error) { setOn(on); toast(error.message); }
  };
  return { on, toggle };
}

