// Times how long the signed-in user stays in a voice call. Joining starts the timer, shown as a header
// button while the call lasts; leaving stops it and shows a notification with the total.
//
// Joins and leaves come from two places, whichever the build has:
// - incoming VOICE_STATE_UPDATE events for our own user id (any platform with the event in its registry)
// - outgoing Voice State Update frames, gateway op 4 (desktop only)

/// VOICE_STATE_UPDATE payload, topics/gateway-events#voice-state-update. `channel_id` is null on leave.
interface VoiceState {
  guild_id?: string | null;
  channel_id: string | null;
  user_id: string;
  session_id?: string;
}

interface ActiveCall {
  channelId: string;
  guildId: string | null;
  start: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

const formatDuration = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};

// Our own user id, to pick our voice state out of everyone else's in the guild.
let me: string | null = null;
phoenix.on(phoenix.gateway.ready, (ready) => {
  me = ready.user.id;
});
phoenix.discord
  .me()
  .then((user) => {
    me ??= user?.id ?? null;
  })
  .catch(() => {});

let call: ActiveCall | null = null;
let button: Phoenix.ButtonRemover | null = null;
let ticker: ReturnType<typeof setInterval> | undefined;

const elapsed = () => (call ? Date.now() - call.start : 0);
const label = () => `In call · ${formatDuration(elapsed())}`;

function startCall(channelId: string, guildId: string | null) {
  call = { channelId, guildId, start: Date.now() };
  phoenix.log.info("call started", channelId);

  button = phoenix.ui.addHeaderButton({
    icon: "res://ic_mana_puzzle_piece_plus",
    label: label(),
    onPress: () => phoenix.ui.toast(label()),
  });
  if (typeof setInterval === "function") {
    ticker = setInterval(() => button?.update({ label: label() }), 1000);
  }
}

function endCall() {
  if (!call) return;
  const duration = formatDuration(elapsed());
  phoenix.log.info("call ended after", duration);
  call = null;

  if (ticker !== undefined) clearInterval(ticker);
  ticker = undefined;
  button?.();
  button = null;

  phoenix.ui.notify({ title: "Call ended", body: `You were in the call for ${duration}.` });
}

// A null channel is a leave; a different channel ends the old call and starts a new one. The same
// channel again (mute, deafen, video, or the server echoing our own op 4) changes nothing.
function applyVoiceChannel(channelId: string | null, guildId: string | null) {
  if (channelId === call?.channelId) return;
  endCall();
  if (channelId) startCall(channelId, guildId);
}

const voiceStateUpdate = phoenix.gateway.voiceStateUpdate as Phoenix.Sig<VoiceState> | undefined;
if (voiceStateUpdate) {
  phoenix.on(voiceStateUpdate, (state) => {
    if (!me || state.user_id !== me) return;
    applyVoiceChannel(state.channel_id, state.guild_id ?? null);
  });
} else {
  phoenix.log.warn("this build has no voiceStateUpdate event, relying on outgoing op 4 only");
}

try {
  phoenix.gateway.onSend(4, (payload) => {
    applyVoiceChannel(payload.channel_id, payload.guild_id);
  });
} catch (err) {
  phoenix.log.warn("can't watch outgoing voice state updates here:", err);
}

phoenix.onUnload(() => {
  if (ticker !== undefined) clearInterval(ticker);
  ticker = undefined;
  call = null;
});
