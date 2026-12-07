import type { FriendNote } from '../types';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
const CLIENT_ID_KEY = 'lvshi_map_client_id_v1';

interface RawCloudNote {
  id: string;
  place_id: string;
  author_name: string;
  content: string;
  tags: string[] | null;
  client_id: string;
  created_at: string;
}

interface RawCloudVote {
  place_id: string;
  client_id: string;
}

export interface CloudSnapshot {
  notesByPlace: Map<string, FriendNote[]>;
  votesByPlace: Map<string, { count: number; votedByMe: boolean }>;
}

export function isCloudSyncEnabled(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export function getClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `c-${crypto.randomUUID()}`
        : `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(CLIENT_ID_KEY, generated);
    return generated;
  } catch {
    return 'c-ephemeral-guest';
  }
}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

export async function fetchCloudSnapshot(): Promise<CloudSnapshot> {
  const empty: CloudSnapshot = {
    notesByPlace: new Map(),
    votesByPlace: new Map(),
  };
  if (!isCloudSyncEnabled()) return empty;

  const clientId = getClientId();
  const [notesRes, votesRes] = await Promise.all([
    fetch(
      `${SUPABASE_URL}/rest/v1/place_notes?select=id,place_id,author_name,content,tags,client_id,created_at&order=created_at.desc&limit=2000`,
      { headers: authHeaders() }
    ),
    fetch(
      `${SUPABASE_URL}/rest/v1/place_votes?select=place_id,client_id&limit=5000`,
      { headers: authHeaders() }
    ),
  ]);

  if (!notesRes.ok || !votesRes.ok) {
    throw new Error(`Cloud sync HTTP ${notesRes.status}/${votesRes.status}`);
  }

  const rawNotes = (await notesRes.json()) as RawCloudNote[];
  const rawVotes = (await votesRes.json()) as RawCloudVote[];

  const notesByPlace = new Map<string, FriendNote[]>();
  for (const row of rawNotes) {
    const list = notesByPlace.get(row.place_id) ?? [];
    list.push({
      id: row.id,
      authorName: row.author_name,
      content: row.content,
      tags: Array.isArray(row.tags) ? row.tags : [],
      createdAt: (row.created_at || '').slice(0, 10) || new Date().toISOString().slice(0, 10),
      clientId: row.client_id,
      isCloud: true,
    });
    notesByPlace.set(row.place_id, list);
  }

  const votesByPlace = new Map<string, { count: number; votedByMe: boolean }>();
  for (const row of rawVotes) {
    const cur = votesByPlace.get(row.place_id) ?? { count: 0, votedByMe: false };
    cur.count += 1;
    if (row.client_id === clientId) {
      cur.votedByMe = true;
    }
    votesByPlace.set(row.place_id, cur);
  }

  return { notesByPlace, votesByPlace };
}

export async function publishCloudNote(
  placeId: string,
  note: FriendNote
): Promise<void> {
  if (!isCloudSyncEnabled()) return;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/place_notes`, {
    method: 'POST',
    headers: authHeaders({ Prefer: 'return=minimal' }),
    body: JSON.stringify({
      id: note.id,
      place_id: placeId,
      author_name: note.authorName.slice(0, 30),
      content: note.content.slice(0, 500),
      tags: note.tags,
      client_id: getClientId(),
    }),
  });
  if (!res.ok) {
    throw new Error(`publishCloudNote failed (${res.status})`);
  }
}

export async function deleteCloudNote(noteId: string): Promise<void> {
  if (!isCloudSyncEnabled()) return;
  const clientId = getClientId();
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/place_notes?id=eq.${encodeURIComponent(noteId)}&client_id=eq.${encodeURIComponent(clientId)}`,
    {
      method: 'DELETE',
      headers: authHeaders({ Prefer: 'return=minimal' }),
    }
  );
  if (!res.ok) {
    throw new Error(`deleteCloudNote failed (${res.status})`);
  }
}

export async function toggleCloudVote(
  placeId: string,
  voted: boolean
): Promise<void> {
  if (!isCloudSyncEnabled()) return;
  const clientId = getClientId();
  if (voted) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/place_votes`, {
      method: 'POST',
      headers: authHeaders({
        Prefer: 'resolution=ignore-duplicates,return=minimal',
      }),
      body: JSON.stringify({
        place_id: placeId,
        client_id: clientId,
      }),
    });
    if (!res.ok) {
      throw new Error(`toggleCloudVote(add) failed (${res.status})`);
    }
  } else {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/place_votes?place_id=eq.${encodeURIComponent(placeId)}&client_id=eq.${encodeURIComponent(clientId)}`,
      {
        method: 'DELETE',
        headers: authHeaders({ Prefer: 'return=minimal' }),
      }
    );
    if (!res.ok) {
      throw new Error(`toggleCloudVote(del) failed (${res.status})`);
    }
  }
}
