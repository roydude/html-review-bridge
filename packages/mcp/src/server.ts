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
    version: '0.1.0'
  });

  server.tool(
    'list_review_sessions',
    'List local HTML Review Bridge sessions and their open/reconfirm/resolved comment counts.',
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
      includeResolved: z.boolean().optional().default(false).describe('Include already resolved comments.')
    },
    async ({ sessionId, includeResolved }) => {
      const found = repo.resolveSession(sessionId);
      if (!found) {
        return {
          content: [{ type: 'text', text: '활성화된 검토 세션이 없습니다. HTML Review Bridge에서 먼저 코멘트를 남겨 주세요.' }]
        };
      }

      const bundle = buildExportBundle(found.session, found.comments, {
        excludeAbsolutePaths: true,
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
        return { content: [{ type: 'text', text: '검토 세션을 찾을 수 없습니다.' }] };
      }
      const comment = commentId
        ? found.comments.find((c) => c.id === commentId)
        : commentNumber
        ? found.comments.find((c) => c.number === commentNumber)
        : found.comments[0];

      if (!comment) {
        return { content: [{ type: 'text', text: '해당 코멘트를 찾을 수 없습니다.' }] };
      }
      if (!comment.capture?.contextPngPath) {
        return { content: [{ type: 'text', text: `#${comment.number} 코멘트에 저장된 캡처 이미지가 없습니다.` }] };
      }

      const base64 = repo.readCapturePngBase64(found.session.id, comment.capture.contextPngPath);
      if (!base64) {
        return { content: [{ type: 'text', text: `캡처 파일을 읽을 수 없습니다: ${comment.capture.contextPngPath}` }] };
      }

      return {
        content: [
          {
            type: 'text',
            text: `#${comment.number} (${comment.id}) 캡처 이미지 — 코멘트: ${comment.body}`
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
    'resolve_comment',
    'Mark a review comment as resolved after applying the requested fix.',
    {
      commentId: z.string().describe('The exact comment ID to mark as resolved.'),
      note: z.string().optional().describe('Optional concise note describing what was changed.')
    },
    async ({ commentId, note }) => {
      const updated = repo.updateCommentStatus(commentId, 'resolved', note);
      if (!updated) {
        return { content: [{ type: 'text', text: `코멘트를 찾을 수 없습니다: ${commentId}` }] };
      }
      return {
        content: [
          {
            type: 'text',
            text: `코멘트 #${updated.number} (${updated.id}) 상태를 resolved로 변경했습니다.`
          }
        ]
      };
    }
  );

  return server;
}
