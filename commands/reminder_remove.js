const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require("discord.js");
const { renderProgress } = require("../utils/progress");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("remind-remove")
    .setDescription("Remove a reminder by id")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false)
    .addStringOption((o) => o.setName("id").setDescription("Reminder id").setRequired(true)),

  async execute(interaction, ctx) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(renderProgress("Working", 10));

    const id = interaction.options.getString("id", true);
    const db = ctx.readJson(ctx.REMINDERS_PATH);

    const before = db.reminders.length;
    db.reminders = db.reminders.filter((r) => r.id !== id);
    const after = db.reminders.length;

    ctx.writeJson(ctx.REMINDERS_PATH, db);
    if (after === before) return interaction.editReply("❌ Not found.");
    await interaction.editReply("✅ Removed.");
  },
};
