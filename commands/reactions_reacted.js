const { SlashCommandBuilder, PermissionFlagsBits, AttachmentBuilder, MessageFlags } = require("discord.js");
const { renderProgress } = require("../utils/progress");

function parseMessageLink(url) {
  const m = String(url).match(/discord\.com\/channels\/(\d+)\/(\d+)\/(\d+)/);
  if (!m) return null;
  return { guildId: m[1], channelId: m[2], messageId: m[3] };
}

function formatUser(user) {
  const discrim = user.discriminator && user.discriminator !== "0" ? `#${user.discriminator}` : "";
  return `${user.username}${discrim} (${user.id})`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("reactions-reacted")
    .setDescription("Export users who reacted to a message (all emojis)")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt.setName("message_link").setDescription("Discord message link").setRequired(true)
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(renderProgress("Working", 10));

    const link = interaction.options.getString("message_link", true);
    const parsed = parseMessageLink(link);
    if (!parsed) return interaction.editReply("Invalid message link.");
    if (parsed.guildId !== interaction.guildId) return interaction.editReply("Link is from a different server.");

    const channel = await interaction.guild.channels.fetch(parsed.channelId).catch(() => null);
    if (!channel || !channel.isTextBased()) return interaction.editReply("Cannot access that channel.");

    const msg = await channel.messages.fetch(parsed.messageId).catch(() => null);
    if (!msg) return interaction.editReply("Cannot fetch that message.");

    if (msg.reactions.cache.size === 0) {
      const file = new AttachmentBuilder(Buffer.from("(none)", "utf8"), { name: "reacted.txt" });
      return interaction.editReply({ content: "No reactions found.", files: [file] });
    }

    const reactedUserIds = new Set();
    for (const reaction of msg.reactions.cache.values()) {
      const users = await reaction.users.fetch().catch(() => null);
      if (!users) continue;
      for (const [id, user] of users) {
        if (!user.bot) reactedUserIds.add(id);
      }
    }

    const lines = [];
    for (const uid of reactedUserIds) {
      const member = await interaction.guild.members.fetch(uid).catch(() => null);
      lines.push(member?.user ? formatUser(member.user) : `Unknown (${uid})`);
    }
    lines.sort((a, b) => a.localeCompare(b));

    const file = new AttachmentBuilder(Buffer.from(lines.join("\n") || "(none)", "utf8"), {
      name: "reacted.txt",
    });
    return interaction.editReply({ content: "Export complete.", files: [file] });
  },
};
