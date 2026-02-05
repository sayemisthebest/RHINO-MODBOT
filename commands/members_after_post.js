const { SlashCommandBuilder, PermissionFlagsBits, AttachmentBuilder, MessageFlags } = require("discord.js");
const { renderProgress } = require("../utils/progress");

function parseMessageLink(url) {
  const m = url.match(/discord\.com\/channels\/(\d+)\/(\d+)\/(\d+)/);
  if (!m) return null;
  return { guildId: m[1], channelId: m[2], messageId: m[3] };
}

function csvEscape(value) {
  const s = value == null ? "" : String(value);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName("members-after-post")
    .setDescription("Export members who sent messages after a specific post (same channel)")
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
    if (!parsed) return interaction.editReply("❌ Invalid message link.");
    if (parsed.guildId !== interaction.guildId) return interaction.editReply("❌ Link is from a different server.");

    const channel = await interaction.guild.channels.fetch(parsed.channelId).catch(() => null);
    if (!channel || !channel.isTextBased()) return interaction.editReply("❌ Can't access that channel.");

    const unique = new Map();
    let afterId = parsed.messageId;

    // Fetch all messages after the target post, no limit (paged 100 at a time)
    while (true) {
      const batch = await channel.messages.fetch({ after: afterId, limit: 100 }).catch(() => null);
      if (!batch || batch.size === 0) break;

      let maxId = afterId;
      for (const msg of batch.values()) {
        if (!msg.author?.bot) {
          const name = msg.member?.displayName || msg.author.username;
          const username = msg.author.username;
          if (!unique.has(msg.author.id)) unique.set(msg.author.id, { name, username });
        }
        if (BigInt(msg.id) > BigInt(maxId)) maxId = msg.id;
      }

      if (maxId === afterId) break;
      afterId = maxId;
      if (batch.size < 100) break;
    }

    const rows = [];
    rows.push(["name", "username"].join(","));
    for (const { name, username } of unique.values()) {
      rows.push([name, username].map(csvEscape).join(","));
    }

    const csv = rows.join("\n");
    const file = new AttachmentBuilder(Buffer.from(csv, "utf8"), { name: "members_after_post.csv" });

    await interaction.editReply({ content: "✅ Export complete.", files: [file] });
  },
};
