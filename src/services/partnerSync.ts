import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { RealtimeChannel, User } from '@supabase/supabase-js';
import {
  AuthUser,
  Contraction,
  Intensity,
  PartnerMember,
  PartnerRoom,
} from '../types/contraction';
import { generateInviteCode, normalizeInviteCode } from '../utils/partnerUtils';
import { getSupabaseClient } from './supabase';

WebBrowser.maybeCompleteAuthSession();

const OAUTH_REDIRECT_URI = AuthSession.makeRedirectUri({
  scheme: 'contractiontimer',
  path: 'auth-callback',
});

interface RoomRow {
  id: string;
  invite_code: string;
  created_by: string;
  active_contraction_start: number | string | null;
  active_started_by_name: string | null;
  water_broke_at: number | string | null;
  session_name: string;
  updated_at: string;
}

interface MemberRow {
  room_id: string;
  user_id: string;
  display_name: string;
  email: string;
  role: 'owner' | 'partner';
  joined_at: string;
}

interface ContractionRow {
  id: string;
  room_id: string;
  started_at: number | string;
  ended_at: number | string;
  intensity: Intensity | null;
  note: string | null;
  logged_by_name: string | null;
}

function toNumOrNull(val: number | string | null | undefined): number | null {
  if (val === null || val === undefined) {
    return null;
  }
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function mapUser(user: User | null): AuthUser | null {
  if (!user) {
    return null;
  }
  const meta = user.user_metadata ?? {};
  const isAnonymous = Boolean(user.is_anonymous || !user.email);
  const displayName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    (user.email ? user.email.split('@')[0] : 'Partner');
  return {
    id: user.id,
    email: user.email ?? '',
    displayName,
    isAnonymous,
  };
}

function mapRoom(row: RoomRow): PartnerRoom {
  return {
    id: row.id,
    inviteCode: row.invite_code,
    createdBy: row.created_by,
    activeContractionStart: toNumOrNull(row.active_contraction_start),
    activeStartedByName: row.active_started_by_name ?? null,
    waterBrokeAt: toNumOrNull(row.water_broke_at),
    sessionName: row.session_name || 'Shared Session',
    updatedAt: row.updated_at,
  };
}

function mapMember(row: MemberRow): PartnerMember {
  return {
    roomId: row.room_id,
    userId: row.user_id,
    displayName: row.display_name,
    email: row.email,
    role: row.role,
    joinedAt: row.joined_at,
  };
}

function mapContraction(row: ContractionRow): Contraction {
  return {
    id: row.id,
    startedAt: Number(row.started_at),
    endedAt: Number(row.ended_at),
    intensity: row.intensity ?? undefined,
    note: row.note ?? undefined,
    loggedByName: row.logged_by_name ?? undefined,
  };
}

function extractUrlParams(url: string): Record<string, string> {
  const params: Record<string, string> = {};
  const hashIdx = url.indexOf('#');
  const queryIdx = url.indexOf('?');

  const parseSegment = (seg: string) => {
    seg.split('&').forEach((pair) => {
      const eq = pair.indexOf('=');
      if (eq > 0) {
        const key = decodeURIComponent(pair.slice(0, eq));
        const val = decodeURIComponent(pair.slice(eq + 1));
        params[key] = val;
      }
    });
  };

  if (queryIdx >= 0) {
    const queryEnd = hashIdx > queryIdx ? hashIdx : url.length;
    parseSegment(url.slice(queryIdx + 1, queryEnd));
  }
  if (hashIdx >= 0) {
    parseSegment(url.slice(hashIdx + 1));
  }
  return params;
}

export function getOAuthRedirectUri(): string {
  return OAUTH_REDIRECT_URI;
}

export async function getCurrentAuthUser(): Promise<AuthUser | null> {
  const client = getSupabaseClient();
  if (!client) {
    return null;
  }
  const { data } = await client.auth.getUser();
  return mapUser(data.user ?? null);
}

export function subscribeToAuthChanges(
  callback: (user: AuthUser | null) => void
): () => void {
  const client = getSupabaseClient();
  if (!client) {
    return () => {};
  }
  const { data } = client.auth.onAuthStateChange((_event, session) => {
    callback(mapUser(session?.user ?? null));
  });
  return () => data.subscription.unsubscribe();
}

export async function ensurePartnerSession(displayName: string): Promise<AuthUser> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured in this build yet.');
  }
  const safeName = displayName.trim() || 'Partner';

  const { data: existing } = await client.auth.getUser();
  if (existing.user) {
    const current = mapUser(existing.user);
    if (current && current.displayName !== safeName) {
      await client.auth.updateUser({ data: { full_name: safeName } }).catch(() => {});
      return { ...current, displayName: safeName };
    }
    if (current) {
      return current;
    }
  }

  const { data, error } = await client.auth.signInAnonymously({
    options: {
      data: { full_name: safeName },
    },
  });
  if (error || !data.user) {
    throw new Error(
      error?.message ||
        'Could not start anonymous partner sync. Make sure Anonymous Sign-Ins are enabled in Supabase.'
    );
  }
  const mapped = mapUser(data.user);
  if (!mapped) {
    throw new Error('Anonymous session created without user profile.');
  }
  return { ...mapped, displayName: safeName };
}

export async function signInWithGoogle(): Promise<AuthUser> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured in this build yet.');
  }

  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: OAUTH_REDIRECT_URI,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data?.url) {
    throw new Error(error?.message || 'Unable to start Google sign-in.');
  }

  const result = await WebBrowser.openAuthSessionAsync(data.url, OAUTH_REDIRECT_URI);
  if (result.type !== 'success' || !result.url) {
    throw new Error('Google sign-in was canceled.');
  }

  const params = extractUrlParams(result.url);
  if (params.error_description || params.error) {
    throw new Error(params.error_description || params.error);
  }

  if (params.code) {
    const { data: sessionData, error: exchangeErr } = await client.auth.exchangeCodeForSession(
      params.code
    );
    if (exchangeErr) {
      throw new Error(exchangeErr.message);
    }
    const mapped = mapUser(sessionData.user ?? null);
    if (!mapped) {
      throw new Error('Sign-in completed but user profile was missing.');
    }
    return mapped;
  }

  if (params.access_token && params.refresh_token) {
    const { data: sessionData, error: setErr } = await client.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    if (setErr) {
      throw new Error(setErr.message);
    }
    const mapped = mapUser(sessionData.user ?? null);
    if (!mapped) {
      throw new Error('Sign-in completed but user profile was missing.');
    }
    return mapped;
  }

  throw new Error('Google sign-in did not return a valid session.');
}

export async function signOutGoogle(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    return;
  }
  await client.auth.signOut();
}

export interface RoomSnapshot {
  room: PartnerRoom;
  members: PartnerMember[];
  contractions: Contraction[];
}

export async function fetchRoomSnapshot(roomId: string): Promise<RoomSnapshot | null> {
  const client = getSupabaseClient();
  if (!client) {
    return null;
  }
  const [roomRes, membersRes, contractionsRes] = await Promise.all([
    client.from('partner_rooms').select('*').eq('id', roomId).maybeSingle(),
    client.from('room_members').select('*').eq('room_id', roomId).order('joined_at', { ascending: true }),
    client
      .from('shared_contractions')
      .select('*')
      .eq('room_id', roomId)
      .order('started_at', { ascending: true }),
  ]);

  if (roomRes.error || !roomRes.data) {
    return null;
  }

  return {
    room: mapRoom(roomRes.data as RoomRow),
    members: ((membersRes.data ?? []) as MemberRow[]).map(mapMember),
    contractions: ((contractionsRes.data ?? []) as ContractionRow[]).map(mapContraction),
  };
}

export async function findExistingUserRoom(userId: string): Promise<RoomSnapshot | null> {
  const client = getSupabaseClient();
  if (!client) {
    return null;
  }
  const { data, error } = await client
    .from('room_members')
    .select('room_id')
    .eq('user_id', userId)
    .order('joined_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data?.room_id) {
    return null;
  }
  return fetchRoomSnapshot(data.room_id as string);
}

export async function createPartnerRoom(
  user: AuthUser,
  initial: {
    activeContractionStart: number | null;
    waterBrokeAt: number | null;
    sessionName: string;
    contractions: Contraction[];
  }
): Promise<RoomSnapshot> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured.');
  }

  let createdRoom: RoomRow | null = null;
  let lastError: string | null = null;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const inviteCode = generateInviteCode(6);
    const { data, error } = await client
      .from('partner_rooms')
      .insert({
        invite_code: inviteCode,
        created_by: user.id,
        active_contraction_start: initial.activeContractionStart,
        active_started_by_name: initial.activeContractionStart ? user.displayName : null,
        water_broke_at: initial.waterBrokeAt,
        session_name: initial.sessionName || 'Shared Session',
      })
      .select('*')
      .single();

    if (!error && data) {
      createdRoom = data as RoomRow;
      break;
    }
    lastError = error?.message ?? 'Could not create partner room.';
  }

  if (!createdRoom) {
    throw new Error(lastError ?? 'Could not create partner room.');
  }

  const { error: memberErr } = await client.from('room_members').insert({
    room_id: createdRoom.id,
    user_id: user.id,
    display_name: user.displayName,
    email: user.email,
    role: 'owner',
  });
  if (memberErr) {
    throw new Error(memberErr.message);
  }

  if (initial.contractions.length > 0) {
    const rows = initial.contractions.map((c) => ({
      id: c.id,
      room_id: createdRoom!.id,
      started_at: c.startedAt,
      ended_at: c.endedAt,
      intensity: c.intensity ?? null,
      note: c.note ?? null,
      logged_by_name: c.loggedByName ?? user.displayName,
    }));
    await client.from('shared_contractions').upsert(rows);
  }

  const snapshot = await fetchRoomSnapshot(createdRoom.id);
  if (!snapshot) {
    throw new Error('Room created, but failed to load synced state.');
  }
  return snapshot;
}

export async function joinPartnerRoom(user: AuthUser, rawCode: string): Promise<RoomSnapshot> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured.');
  }
  const cleanCode = normalizeInviteCode(rawCode);
  if (cleanCode.length !== 6) {
    throw new Error('Please enter a valid 6-character partner code.');
  }

  const { data, error } = await client.rpc('join_room_by_code', {
    p_code: cleanCode,
    p_display_name: user.displayName,
    p_email: user.email,
  });

  if (error || !data) {
    throw new Error(error?.message || 'No shared room found for that code.');
  }

  const roomRow = Array.isArray(data) ? (data[0] as RoomRow) : (data as RoomRow);
  const snapshot = await fetchRoomSnapshot(roomRow.id);
  if (!snapshot) {
    throw new Error('Joined room, but failed to load synced data.');
  }
  return snapshot;
}

export async function leavePartnerRoom(roomId: string, userId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    return;
  }
  await client.from('room_members').delete().eq('room_id', roomId).eq('user_id', userId);
}

export async function removePartnerMember(roomId: string, targetUserId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured.');
  }
  const { error } = await client
    .from('room_members')
    .delete()
    .eq('room_id', roomId)
    .eq('user_id', targetUserId);
  if (error) {
    throw new Error(error.message);
  }
}

export async function regeneratePartnerRoomCode(roomId: string): Promise<PartnerRoom> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured.');
  }
  let lastError: string | null = null;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const newCode = generateInviteCode(6);
    const { data, error } = await client.rpc('regenerate_room_code', {
      p_room_id: roomId,
      p_new_code: newCode,
    });
    if (!error && data) {
      const row = Array.isArray(data) ? (data[0] as RoomRow) : (data as RoomRow);
      return mapRoom(row);
    }
    lastError = error?.message ?? 'Could not generate a new invite code.';
  }
  throw new Error(lastError ?? 'Could not generate a new invite code.');
}

export interface RoomSubscriptionHandlers {
  onRoomUpdate: (room: PartnerRoom) => void;
  onContractionUpsert: (contraction: Contraction) => void;
  onContractionDelete: (id: string) => void;
  onMembersChanged: (members: PartnerMember[]) => void;
  onStatusChange: (status: 'connecting' | 'synced' | 'error') => void;
}

export function subscribeToRoom(
  roomId: string,
  handlers: RoomSubscriptionHandlers
): () => void {
  const client = getSupabaseClient();
  if (!client) {
    return () => {};
  }

  handlers.onStatusChange('connecting');

  const channel: RealtimeChannel = client
    .channel(`partner-room-${roomId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'partner_rooms',
        filter: `id=eq.${roomId}`,
      },
      (payload) => {
        if (payload.new && typeof payload.new === 'object' && 'id' in payload.new) {
          handlers.onRoomUpdate(mapRoom(payload.new as RoomRow));
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'shared_contractions',
        filter: `room_id=eq.${roomId}`,
      },
      (payload) => {
        if (payload.eventType === 'DELETE') {
          const oldRow = payload.old as { id?: string } | null;
          if (oldRow?.id) {
            handlers.onContractionDelete(oldRow.id);
          }
        } else if (payload.new && typeof payload.new === 'object' && 'id' in payload.new) {
          handlers.onContractionUpsert(mapContraction(payload.new as ContractionRow));
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'room_members',
        filter: `room_id=eq.${roomId}`,
      },
      async () => {
        const { data } = await client
          .from('room_members')
          .select('*')
          .eq('room_id', roomId)
          .order('joined_at', { ascending: true });
        if (data) {
          handlers.onMembersChanged((data as MemberRow[]).map(mapMember));
        }
      }
    )
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        handlers.onStatusChange('synced');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        handlers.onStatusChange('error');
      }
    });

  return () => {
    client.removeChannel(channel).catch(() => {});
  };
}

export async function syncStartContraction(
  roomId: string,
  startedAt: number,
  startedByName: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client
    .from('partner_rooms')
    .update({
      active_contraction_start: startedAt,
      active_started_by_name: startedByName,
      updated_at: new Date().toISOString(),
    })
    .eq('id', roomId);
}

export async function syncClearActiveContraction(roomId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client
    .from('partner_rooms')
    .update({
      active_contraction_start: null,
      active_started_by_name: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', roomId);
}

export async function syncStopContraction(
  roomId: string,
  contraction: Contraction
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await Promise.all([
    client
      .from('partner_rooms')
      .update({
        active_contraction_start: null,
        active_started_by_name: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', roomId),
    client.from('shared_contractions').upsert({
      id: contraction.id,
      room_id: roomId,
      started_at: contraction.startedAt,
      ended_at: contraction.endedAt,
      intensity: contraction.intensity ?? null,
      note: contraction.note ?? null,
      logged_by_name: contraction.loggedByName ?? null,
      updated_at: new Date().toISOString(),
    }),
  ]);
}

export async function syncUpsertContraction(
  roomId: string,
  contraction: Contraction
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.from('shared_contractions').upsert({
    id: contraction.id,
    room_id: roomId,
    started_at: contraction.startedAt,
    ended_at: contraction.endedAt,
    intensity: contraction.intensity ?? null,
    note: contraction.note ?? null,
    logged_by_name: contraction.loggedByName ?? null,
    updated_at: new Date().toISOString(),
  });
}

export async function syncDeleteContraction(roomId: string, id: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.from('shared_contractions').delete().eq('room_id', roomId).eq('id', id);
}

export async function syncWaterBroke(roomId: string, timestamp: number | null): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client
    .from('partner_rooms')
    .update({
      water_broke_at: timestamp,
      updated_at: new Date().toISOString(),
    })
    .eq('id', roomId);
}

export async function syncResetRoomSession(roomId: string, sessionName: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await Promise.all([
    client.from('shared_contractions').delete().eq('room_id', roomId),
    client
      .from('partner_rooms')
      .update({
        active_contraction_start: null,
        active_started_by_name: null,
        water_broke_at: null,
        session_name: sessionName,
        updated_at: new Date().toISOString(),
      })
      .eq('id', roomId),
  ]);
}
