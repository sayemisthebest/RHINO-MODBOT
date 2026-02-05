const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  ChannelType,
} = require("discord.js");
const { renderProgress } = require("../utils/progress");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("purge")
    .setDescription("Bulk delete messages (max 100)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false)
    .addIntegerOption((opt) =>
      opt.setName("amount").setDescription("Number of messages (1-100)").setRequired(true).setMinValue(1).setMaxValue(100)
    )
    .addChannelOption((opt) =>
      opt
        .setName("channel")
        .setDescription("Optional: channel to purge (default: current channel)")
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false)
    )
    .addUserOption((opt) =>
      opt.setName("user").setDescription("Optional: delete only messages from this user").setRequired(false)
    ),
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(renderProgress("Working", 10));

    const botPerms = interaction.appPermissions;
    if (!botPerms || !botPerms.has(PermissionFlagsBits.ManageMessages)) {
      await interaction.editReply("I need the Manage Messages permission to do that.");
      return;
    }

    const amount = interaction.options.getInteger("amount", true);
    const targetChannel = interaction.options.getChannel("channel") || interaction.channel;
    const user = interaction.options.getUser("user");

    if (!targetChannel || !targetChannel.isTextBased() || typeof targetChannel.bulkDelete !== "function") {
      await interaction.editReply("Selected channel is not purge-capable.");
      return;
    }

    const botPermsInTarget = targetChannel.permissionsFor(interaction.guild.members.me);
    if (!botPermsInTarget || !botPermsInTarget.has(PermissionFlagsBits.ManageMessages)) {
      await interaction.editReply("I need Manage Messages permission in the selected channel.");
      return;
    }

    const fetched = await targetChannel.messages.fetch({ limit: 100 });
    const toDelete = [];

    for (const msg of fetched.values()) {
      if (toDelete.length >= amount) break;
      if (user && msg.author.id !== user.id) continue;
      toDelete.push(msg);
    }

    const deleted = await targetChannel.bulkDelete(toDelete, true);
    await interaction.editReply(`Deleted **${deleted.size}** message(s) in <#${targetChannel.id}>.`);
  },
};
