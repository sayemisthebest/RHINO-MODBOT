const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require("discord.js");
const { renderProgress } = require("../utils/progress");

function parseDurationToMs(s) {
  // supports: 10m, 2h, 3d, 45s
  const m = String(s).trim().match(/^(\d+)\s*([smhd])$/i);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  const unit = m[2].toLowerCase();
  const mult = unit === "s" ? 1000 : unit === "m" ? 60000 : unit === "h" ? 3600000 : 86400000;
  return n * mult;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("remind")
    .setDescription("Set a reminder that mentions a user with a note")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false)
    .addUserOption((o) => o.setName("user").setDescription("User to remind").setRequired(true))
    .addStringOption((o) => o.setName("in").setDescription("When (e.g. 10m, 2h, 1d)").setRequired(true))
    .addStringOption((o) => o.setName("note").setDescription("Reminder note").setRequired(true))
    .addChannelOption((o) => o.setName("channel").setDescription("Where to post reminder (default: here)").setRequired(false)),

  async execute(interaction, ctx) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(renderProgress("Working", 10));

    const user = interaction.options.getUser("user", true);
    const when = interaction.options.getString("in", true);
    const note = interaction.options.getString("note", true);
    const channel = interaction.options.getChannel("channel") || interaction.channel;

    const ms = parseDurationToMs(when);
    if (!ms) return interaction.editReply("❌ Invalid time. Use like `10m`, `2h`, `1d`, `45s`.");

    const db = ctx.readJson(ctx.REMINDERS_PATH);
    const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;

    db.reminders.push({
      id,
      guildId: interaction.guildId,
      channelId: channel.id,
      userId: user.id,
      note,
      dueAt: Date.now() + ms,
      createdBy: interaction.user.id,
      createdAt: Date.now(),
      sent: false,
    });

    ctx.writeJson(ctx.REMINDERS_PATH, db);
    await interaction.editReply(`✅ Reminder set for <@${user.id}> in **${when}**. (id: \`${id}\`)`);
  },
};
