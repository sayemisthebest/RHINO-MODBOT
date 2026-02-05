const { SlashCommandBuilder, PermissionFlagsBits, AttachmentBuilder, MessageFlags } = require("discord.js");
const { renderProgress } = require("../utils/progress");

function parseMessageLink(url) {
  const m = url.match(/discord\.com\/channels\/(\d+)\/(\d+)\/(\d+)/);
  if (!m) return null;
  return { guildId: m[1], channelId: m[2], messageId: m[3] };
}

function formatUserLine(user) {
  const discrim = user.discriminator && user.discriminator !== "0" ? `#${user.discriminator}` : "";
  return `${user.username}${discrim} (${user.id})`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("reactions-extract")
    .setDescription("Extract reacted + non-reacted users from a message link")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt.setName("message_link").setDescription("Discord message link").setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName("emoji").setDescription("Optional emoji filter (e.g. ✅ or <:name:id>)").setRequired(false)
    )
    .addRoleOption((opt) =>
      opt.setName("role").setDescription("Optional role to compute non-reacted from").setRequired(false)
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    await interaction.editReply(renderProgress("Working", 10));

    const link = interaction.options.getString("message_link", true);
    const emojiFilter = interaction.options.getString("emoji") || null;
    const role = interaction.options.getRole("role") || null;

    const parsed = parseMessageLink(link);
    if (!parsed) return interaction.editReply("❌ Invalid message link.");
    if (parsed.guildId !== interaction.guildId) return interaction.editReply("❌ Link is from a different server.");

    const channel = await interaction.guild.channels.fetch(parsed.channelId).catch(() => null);
    if (!channel || !channel.isTextBased()) return interaction.editReply("❌ Can't access that channel.");

    const msg = await channel.messages.fetch(parsed.messageId).catch(() => null);
    if (!msg) return interaction.editReply("❌ Can't fetch that message.");

    if (msg.reactions.cache.size === 0) return interaction.editReply("ℹ️ No reactions found on that message.");

    const reactedUserIds = new Set();

    const addUsersFromReaction = async (reaction) => {
      const users = await reaction.users.fetch();
      for (const [id, user] of users) if (!user.bot) reactedUserIds.add(id);
    };

    if (emojiFilter) {
      let matched = null;
      for (const reaction of msg.reactions.cache.values()) {
        const e = reaction.emoji;
        const asText = e.id ? `<:${e.name}:${e.id}>` : e.name;
        if (emojiFilter === e.name || emojiFilter === asText) {
          matched = reaction;
          break;
        }
      }
      if (!matched) return interaction.editReply(`❌ Emoji "${emojiFilter}" not found on that message.`);
      await addUsersFromReaction(matched);
    } else {
      for (const reaction of msg.reactions.cache.values()) await addUsersFromReaction(reaction);
    }

    const reactedLines = [];
    for (const uid of reactedUserIds) {
      const member = await interaction.guild.members.fetch(uid).catch(() => null);
      reactedLines.push(member?.user ? formatUserLine(member.user) : `Unknown (${uid})`);
    }
    reactedLines.sort((a, b) => a.localeCompare(b));

    let notReactedLines = null;
    if (role) {
      await interaction.guild.members.fetch().catch(() => null);
      const roleIds = role.members.map((m) => m.id);
      const notIds = roleIds.filter((id) => !reactedUserIds.has(id));
      notReactedLines = notIds
        .map((id) => {
          const m = role.members.get(id);
          return m?.user ? formatUserLine(m.user) : `Unknown (${id})`;
        })
        .sort((a, b) => a.localeCompare(b));
    }

    const files = [];
    files.push(
      new AttachmentBuilder(Buffer.from((reactedLines.length ? reactedLines.join("\n") : "(none)"), "utf8"), {
        name: "reacted.txt",
      })
    );

    if (notReactedLines) {
      files.push(
        new AttachmentBuilder(Buffer.from((notReactedLines.length ? notReactedLines.join("\n") : "(none)"), "utf8"), {
          name: "not_reacted.txt",
        })
      );
    }

    await interaction.editReply({
      content: `✅ Done.${emojiFilter ? ` (emoji: ${emojiFilter})` : ""}${role ? ` (non-reacted from: @${role.name})` : ""}`,
      files,
    });
  },
};
