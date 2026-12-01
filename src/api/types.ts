export interface User {
  id: string;
  username: string;
  nickname: string;
}
export interface LoginResult {
  accessToken: string;
  tokenType: "Bearer";
  user: User;
}
export interface Credentials {
  username: string;
  password: string;
}
export interface Registration extends Credentials {
  nickname: string;
}
export interface Conversation {
  id: string;
  kind: "direct" | "group";
  name: string;
  ownerId: string;
}
export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  clientId: string;
  content: string;
  createTime: string;
}
export interface Page<T> {
  list: T[];
  total: number;
  pageNum: number;
  pageSize: number;
}
export interface History {
  list: Message[];
  hasMore: boolean;
  nextCursor: string;
}
export interface Ticket {
  ticket: string;
  expiresIn: number;
}
export interface MessageEvent {
  type: "message";
  data: Message;
}
export interface MessageInput {
  clientId: string;
  content: string;
}
export interface PendingMessage extends MessageInput {
  conversationId: string;
  createdAt: string;
  state: "sending" | "failed";
  error: string;
}
