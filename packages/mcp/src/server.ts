import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { buildExportBundle } from '@html-review-bridge/core';
import { z } from 'zod';
import { LocalReviewRepository } from './repository.js';

/**
 * Creates a strictly local stdio MCP server (zero open network ports).
 */
export function createReviewMcpServer(dataDir?: string): McpServer {
  const repo = new LocalReviewRepository(dataDir);

  const server = new McpServer({
    name: 'html-review-bridge',
    version: '1.1.1'
  });

  server.tool(
    'list_review_sessions',
    'List local HTML Review Bridge sessions and their open/sent/reconfirm/resolved comment counts.',
    {},
    async () => {
      const sessions = repo.listSessions();
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ sessions }, null, 2)
          }
        ]
      };
    }
  );

  server.tool(
    'get_review_comments',
    'Get structured review comments (Markdown summary + sanitized JSON metadata) for a session. Defaults to the currently active review session.',
    {
      sessionId: z.string().optional().describe('Target review session ID. Omit to use the active session.'),
      includeSent: z.boolean().optional().default(true).describe('Include comments in Verify (sent) status.'),
      includeResolved: z.boolean().optional().default(false).describe('Include already resolved comments.')
    },
    async ({ sessionId, includeSent, includeResolved }) => {
      const found = repo.resolveSession(sessionId);
      if (!found) {
        return {
          content: [{ type: 'text', text: 'No active review session found. Leave a comment in HTML Review Bridge first.' }]
        };
      }

      const bundle = buildExportBundle(found.session, found.comments, {
        excludeAbsolutePaths: true,
        includeSent,
        includeResolved
      });

      return {
        content: [
          {
            type: 'text',
            text: `${bundle.reviewMd}\n\n---\n### JSON Metadata\n\`\`\`json\n${bundle.reviewJson}\n\`\`\``
          }
        ]
      };
    }
  );

  server.tool(
    'get_comment_capture',
    'Retrieve the cropped context PNG screenshot for a specific review comment so you can visually inspect the exact target area.',
    {
      sessionId: z.string().optional().describe('Target session ID. Omit to use the active session.'),
      commentId: z.string().optional().describe('Comment ID (e.g. c_123...).'),
      commentNumber: z.number().int().positive().optional().describe('1-based comment number if commentId is omitted.')
    },
    async ({ sessionId, commentId, commentNumber }) => {
      const found = repo.resolveSession(sessionId);
      if (!found) {
        return { content: [{ type: 'text', text: 'Review session not found.' }] };
      }
      const comment = commentId
        ? found.comments.find((c) => c.id === commentId)
        : commentNumber
        ? found.comments.find((c) => c.number === commentNumber)
        : found.comments[0];

      if (!comment) {
        return { content: [{ type: 'text', text: 'Comment not found.' }] };
      }
      if (!comment.capture?.contextPngPath) {
        return { content: [{ type: 'text', text: `Comment #${comment.number} does not have a saved screenshot.` }] };
      }

      const base64 = repo.readCapturePngBase64(found.session.id, comment.capture.contextPngPath);
      if (!base64) {
        return { content: [{ type: 'text', text: `Could not read capture file: ${comment.capture.contextPngPath}` }] };
      }

      return {
        content: [
          {
            type: 'text',
            text: `#${comment.number} (${comment.id}) screenshot — Comment: ${comment.body}`
          },
          {
            type: 'image',
            data: base64,
            mimeType: 'image/png'
          }
        ]
      };
    }
  );

  server.tool(
    'mark_ready_for_verify',
    'Mark a review comment as fixed by the agent and awaiting human visual verification (keeps original crop pinned in the Verify queue).',
    {
      commentId: z.string().describe('The exact comment ID to mark ready for verification.'),
      note: z.string().optional().describe('Concise summary of what was fixed so the reviewer knows what to check.')
    },
    async ({ commentId, note }) => {
      const updated = repo.updateCommentStatus(commentId, 'sent', note);
      if (!updated) {
        return { content: [{ type: 'text', text: `Comment not found: ${commentId}` }] };
      }
      return {
        content: [
          {
            type: 'text',
            text: `Comment #${updated.number} (${updated.id}) moved to Verify queue (sent) awaiting human visual check.`
          }
        ]
      };
    }
  );

  server.tool(
    'resolve_comment',
    'Mark a review comment as resolved (or optionally sent/verify) after applying the requested fix.',
    {
      commentId: z.string().describe('The exact comment ID to update.'),
      note: z.string().optional().describe('Optional concise note describing what was changed.'),
      status: z.enum(['sent', 'resolved']).optional().default('resolved').describe('Target status: use "sent" to keep it in Verify queue for human check, or "resolved" to close it.')
    },
    async ({ commentId, note, status }) => {
      const updated = repo.updateCommentStatus(commentId, status, note);
      if (!updated) {
        return { content: [{ type: 'text', text: `Comment not found: ${commentId}` }] };
      }
      return {
        content: [
          {
            type: 'text',
            text: `Updated comment #${updated.number} (${updated.id}) status to ${updated.status}.`
          }
        ]
      };
    }
  );

  return server;
}
