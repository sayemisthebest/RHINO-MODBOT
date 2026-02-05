const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require("discord.js");
const { renderProgress } = require("../utils/progress");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("remind-list")
    .setDescription("List pending reminders (this server)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false),

  async execute(interaction, ctx) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(renderProgress("Working", 10));

    const db = ctx.readJson(ctx.REMINDERS_PATH);
    const pending = db.reminders
      .filter((r) => r.guildId === interaction.guildId && !r.sent)
      .sort((a, b) => a.dueAt - b.dueAt)
      .slice(0, 25);

    if (!pending.length) return interaction.editReply("ℹ️ No pending reminders.");

    const lines = pending.map((r) => {
      const inMs = r.dueAt - Date.now();
      const mins = Math.max(0, Math.round(inMs / 60000));
      return `• \`${r.id}\` → <@${r.userId}> in ~${mins}m | note: ${r.note}`;
    });

    await interaction.editReply(lines.join("\n"));
  },
};
