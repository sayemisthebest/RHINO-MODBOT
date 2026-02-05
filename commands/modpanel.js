const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require("discord.js");
const { renderProgress } = require("../utils/progress");

function buildMainPanel() {
  const embed = new EmbedBuilder()
    .setTitle("🛡 MOD CONTROL PANEL")
    .setDescription("Choose a section to continue.");

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("modpanel:tickets").setLabel("Tickets").setEmoji("🎫").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("modpanel:purge").setLabel("Purge").setEmoji("🧹").setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId("modpanel:roles").setLabel("Roles").setEmoji("🎭").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("modpanel:reactions").setLabel("Reactions").setEmoji("📊").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("modpanel:reminders").setLabel("Reminders").setEmoji("⏰").setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [row] };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("modpanel")
    .setDescription("Open the moderation control panel")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(renderProgress("Working", 10));
    const panel = buildMainPanel();
    await interaction.editReply(panel);
  },
};

module.exports.buildMainPanel = buildMainPanel;
