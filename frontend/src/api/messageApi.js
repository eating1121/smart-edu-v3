import client from './client';

const messageApi = {
  /**
   * POST /api/v1/messages/send
   */
  sendMessage(data) {
    return client.post('/messages/send', data);
  },

  /**
   * GET /api/v1/messages?courseId={courseId}&receiverId={receiverId}
   */
  getMessages(courseId, receiverId, params = {}) {
    return client.get('/messages', { params: { courseId, receiverId, ...params } });
  },

  /**
   * GET /api/v1/messages/conversation/:userId
   */
  getConversation(userId) {
    return client.get(`/messages/conversation/${userId}`);
  },

  /**
   * POST /api/v1/messages/:id/read
   */
  markRead(messageId) {
    return client.post(`/messages/${messageId}/read`);
  },
};

export default messageApi;
