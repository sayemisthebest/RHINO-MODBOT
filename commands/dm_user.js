const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require("discord.js");
const { renderProgress } = require("../utils/progress");

// This needs to be managed from index.js since it's a global map
// We'll pass it through the context similar to how paths are passed

module.exports = {
  data: new SlashCommandBuilder()
    .setName("dmuser")
    .setDescription("Send DM to user(s)")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addSubcommand((sub) =>
      sub
        .setName("single")
        .setDescription("Send a DM to a single user")
        .addUserOption((o) => o.setName("user").setDescription("User to DM").setRequired(true))
        .addStringOption((o) => o.setName("message").setDescription("Message to send").setRequired(true))
        .addAttachmentOption((o) => o.setName("file").setDescription("Optional file/media to send").setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName("bulk")
        .setDescription("Send DMs to multiple users from a file")
        .addStringOption((o) => o.setName("message").setDescription("Message to send to all users").setRequired(true))
    ),

  async execute(interaction, ctx) {
    const subcommand = interaction.options.getSubcommand();

    if (subcommand === "single") {
      await handleSingleDM(interaction);
    } else if (subcommand === "bulk") {
      await handleBulkDM(interaction, ctx);
    }
  },
};

async function handleSingleDM(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  await interaction.editReply(renderProgress("Sending DM", 20));

  const user = interaction.options.getUser("user", true);
  const message = interaction.options.getString("message", true);
  const file = interaction.options.getAttachment("file");

  try {
    const dmOptions = { content: message };
    if (file) {
      dmOptions.files = [file.url];
    }
    await user.send(dmOptions);
    await interaction.editReply(`✅ DM sent to **${user.username}**${file ? " with file" : ""}`);
  } catch (err) {
    console.error(err);
    await interaction.editReply(
      `❌ Failed to send DM to **${user.username}**. They may have DMs disabled.`
    );
  }
}

async function handleBulkDM(interaction, ctx) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  
  const messageContent = interaction.options.getString("message", true);
  
  // Set up pending DM operation
  // This expects pendingDMOps to be passed through context from index.js
  if (ctx.pendingDMOps) {
    const key = `${interaction.guildId}:${interaction.user.id}`;
    ctx.pendingDMOps.set(key, {
      messageContent,
      channelId: interaction.channelId,
      expiresAt: Date.now() + 2 * 60 * 1000, // 2 minutes
    });

    // Set timeout to cleanup if not used
    setTimeout(() => {
      const cur = ctx.pendingDMOps.get(key);
      if (cur && cur.expiresAt <= Date.now()) ctx.pendingDMOps.delete(key);
    }, 2 * 60 * 1000 + 1000);
  }

  await interaction.editReply(
    renderProgress("Ready for file", 25) +
    "\n\n📁 Please upload a **.txt** file in this channel within 2 minutes.\n\n" +
    `**File format:** One user ID or username per line (comments starting with # are ignored)\n\n` +
    `� **Optional:** You can also attach media files (images, documents, etc.) in the same message.\n\n` +
    `�📝 **Message to send:**\n\`\`\`\n${messageContent}\n\`\`\``
  );
}

