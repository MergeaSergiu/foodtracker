import { useState } from 'react';
import { Image } from 'react-native';

import { supabase } from '@/lib/supabase';

import { LinkButton } from './kit';
import { showToast } from './toast';

/** Fotografiile sunt private; adresa e valabilă câteva minute și se cere doar la nevoie. */
export function LabelPhoto({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const open = async () => {
    const { data } = await supabase.storage.from('etichete').createSignedUrl(path, 300);
    if (data) setUrl(data.signedUrl);
    else showToast('Nu am putut deschide fotografia. Verifică internetul.');
  };
  if (!url) return <LinkButton label="Vezi eticheta" onPress={open} />;
  return <Image source={{ uri: url }} resizeMode="contain" accessibilityLabel="Fotografia etichetei" style={{ width: '100%', height: 260, borderRadius: 12 }} />;
}
