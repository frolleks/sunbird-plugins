export default {
   description: "Shows how long you've been in a voice call",
   version: "0.1.0",
   author: "frolleks",
   enabled: false,
   permissions: {
      gateway: ["ready", "voiceStateUpdate"],
      gatewaySend: [4],
      discord: ["GET /users/@me"],
   },
} satisfies Phoenix.Manifest;
