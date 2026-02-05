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

module.exports = {
  data: new SlashCommandBuilder()
    .setName("ticket-setup")
    .setDescription("Deploy one-click ticket button")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .setDMPermission(false)
    .addRoleOption((o) =>
      o.setName("staff_role").setDescription("Staff role that can view/manage tickets").setRequired(true)
    )
    .addChannelOption((o) =>
      o
        .setName("channel")
        .setDescription("Optional: channel to post the ticket button (default: current)")
        .setRequired(false)
    )
    .addChannelOption((o) =>
      o.setName("category").setDescription("Category where ticket channels will be created").setRequired(false)
    ),

  async execute(interaction, ctx) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(renderProgress("Working", 10));

    const channel = interaction.options.getChannel("channel") || interaction.channel;
    const category = interaction.options.getChannel("category");
    const staffRole = interaction.options.getRole("staff_role", true);

    if (!channel.isTextBased()) return interaction.editReply("Channel must be a text channel.");
    if (category && category.type !== 4) return interaction.editReply("Category must be a category channel.");

    const db = ctx.readJson(ctx.TICKETS_PATH);

    db.setups[channel.id] = {
      channelId: channel.id,
      categoryId: category ? category.id : null,
      staffRoleIds: [staffRole.id],
      createdBy: interaction.user.id,
      createdAt: Date.now(),
    };

    ctx.writeJson(ctx.TICKETS_PATH, db);

    const embed = new EmbedBuilder()
      .setTitle("Support Tickets")
      .setDescription("Click the button below to create a ticket.")
      .addFields({ name: "Staff", value: `<@&${staffRole.id}>` });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("ticket_create")
        .setLabel("Create Ticket")
        .setStyle(ButtonStyle.Primary)
    );

    await channel.send({ embeds: [embed], components: [row] });
    await interaction.editReply(`Ticket panel deployed in <#${channel.id}>`);
  },
};
