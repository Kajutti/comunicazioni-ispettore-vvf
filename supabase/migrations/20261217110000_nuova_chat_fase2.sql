-- NUOVA CHAT, FASE 2: da applicare insieme alla pubblicazione della nuova interfaccia.
-- Chiude le strade dirette usate dalla versione 53: ora tutto passa dalle funzioni controllate.
drop policy if exists "ispettore create conversations" on public.conversations;
drop policy if exists "ispettore update conversations" on public.conversations;
revoke insert,update,delete on public.conversations from authenticated;
drop policy if exists "chat managers add participants to own chats" on public.conversation_members;
drop policy if exists "chat managers remove own membership" on public.conversation_members;
revoke insert,delete on public.conversation_members from authenticated;
revoke update(last_read_at) on public.conversation_members from authenticated;
drop function if exists public.delete_my_conversation(uuid);
