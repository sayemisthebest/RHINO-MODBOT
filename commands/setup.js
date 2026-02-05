const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require("discord.js");
const { renderProgress } = require("../utils/progress");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("setup")
    .setDescription("Show guided setup steps for this server")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addRoleOption((o) =>
      o.setName("staff_role").setDescription("Role that can view/manage tickets").setRequired(true)
    )
    .addChannelOption((o) =>
      o
        .setName("ticket_channel")
        .setDescription("Channel where ticket panel will be posted")
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    )
    .addChannelOption((o) =>
      o
        .setName("ticket_category")
        .setDescription("Category where ticket channels should be created")
        .addChannelTypes(ChannelType.GuildCategory)
        .setRequired(false)
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(renderProgress("Working", 10));

    const staffRole = interaction.options.getRole("staff_role", true);
    const ticketChannel = interaction.options.getChannel("ticket_channel", true);
    const ticketCategory = interaction.options.getChannel("ticket_category");

    if (!ticketChannel || !ticketChannel.isTextBased()) {
      return interaction.editReply("Ticket channel must be a text channel.");
    }

    return interaction.editReply(
      `Setup guide:\n` +
        `1. Ensure bot has Manage Channels and Manage Messages permissions.\n` +
        `2. Run /ticket-setup with these values:\n` +
        `channel: <#${ticketChannel.id}>\n` +
        `staff_role: <@&${staffRole.id}>\n` +
        `${ticketCategory ? `category: <#${ticketCategory.id}>\n` : ""}` +
        `3. Test by clicking Create Ticket in the panel.`
    );
  },
};
