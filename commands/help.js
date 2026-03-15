const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require("discord.js");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("help")
    .setDescription("Show command help and usage")
    .setDMPermission(false),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const embed = new EmbedBuilder()
      .setTitle("RHINO MOD - Command Help")
      .setDescription("Quick guide for available commands.")
      .addFields(
        {
          name: "Panel",
          value: "`/modpanel` - Open button-based moderation panel",
        },
        {
          name: "Purge",
          value:
            "`/purge amount:<1-100>`\n`/purge amount:<1-100> channel:#channel`\n`/purge amount:<1-100> channel:#channel user:@user`",
        },
        {
          name: "Tickets",
          value: "`/ticket-setup channel:#channel staff_role:@role [category:#category]`",
        },
        {
          name: "Reminders",
          value:
            "`/remind user:@user in:10m note:... [channel:#channel]`\n`/remind-list`\n`/remind-remove id:<id>`",
        },
        {
          name: "Role From File",
          value:
            "`/roles-add-from-file role:@role file:<txt>`\n`/roles-remove-from-file role:@role file:<txt>`",
        },
        {
          name: "Reaction Reports",
          value:
            "`/reactions-reacted message_link:<link>`\n`/reactions-nonreacted message_link:<link>`",
        },
        {
          name: "Exports",
          value:
            "`/members-export`\n`/members-after-post message_link:<link>`",
        },
        {
          name: "Direct Messages",
          value:
            "`/dmuser single user:@user message:<text> [file:attachment]`\n`/dmuser bulk message:<text>` (upload .txt with usernames/IDs, optionally attach media files)",
        }
      )
      .setFooter({ text: "Tip: Most moderation commands require admin/mod permissions." });

    await interaction.editReply({ embeds: [embed] });
  },
};
