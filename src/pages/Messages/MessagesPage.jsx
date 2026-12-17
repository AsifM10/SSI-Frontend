import { useEffect, useState, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Input, Button, Avatar, Tag, Empty, message, Popconfirm } from "antd";
import {
  SendOutlined,
  UserOutlined,
  SyncOutlined,
  DeleteOutlined,
  MessageOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
} from "@ant-design/icons";
import { useDispatch, useSelector } from "react-redux";
import DashboardLayout from "../../layouts/DashboardLayout/DashboardLayout";
import {
  fetchBasicMessages,
  sendBasicMessage,
  deleteBasicMessage,
  selectMessages,
  selectActiveConnectionId,
  setActiveConnection,
  selectMessagingSending,
  isOwnMessage,
  messageTime,
} from "../../store/slices/messagingSlice";
import {
  fetchConnectionsList,
  selectConnections,
} from "../../store/slices/connectionsSlice";
import "./MessagesPage.css";

export const MessagesPage = () => {
  const dispatch = useDispatch();
  const connections = useSelector(selectConnections);
  const messages = useSelector(selectMessages);
  const activeConnectionId = useSelector(selectActiveConnectionId);
  const sending = useSelector(selectMessagingSending);

  const [inputContent, setInputContent] = useState("");
  const messagesEndRef = useRef(null);
  const isNarrow = () => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
  // Conversation list: open beside the chat on wide screens, slides over it on phones
  const [sidebarOpen, setSidebarOpen] = useState(() => !isNarrow());

  const chooseConversation = (connId) => {
    dispatch(setActiveConnection(connId));
    if (isNarrow()) setSidebarOpen(false);
  };

  useEffect(() => {
    dispatch(fetchConnectionsList());
    dispatch(fetchBasicMessages());
  }, [dispatch]);

  // A notification link names the conversation to open (?connection=<id>).
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedConnectionId = searchParams.get("connection");
  useEffect(() => {
    if (!linkedConnectionId || connections.length === 0) return;
    // Only a conversation that is still in the list; a removed connection leaves the default.
    if (connections.some((c) => (c.connection_id || c.id) === linkedConnectionId)) {
      dispatch(setActiveConnection(linkedConnectionId));
      if (isNarrow()) setSidebarOpen(false);
    }
    setSearchParams({}, { replace: true });
  }, [linkedConnectionId, connections, dispatch, setSearchParams]);

  // Set default active connection if none selected
  useEffect(() => {
    if (linkedConnectionId) return; // the linked conversation is chosen above
    if (!activeConnectionId && connections.length > 0) {
      const firstActive = connections.find((c) => c.state === "active" && !c.is_endorser) || connections[0];
      const connId = firstActive.connection_id || firstActive.id;
      if (connId) {
        dispatch(setActiveConnection(connId));
      }
    }
  }, [connections, activeConnectionId, linkedConnectionId, dispatch]);

  // Newest message at the bottom: jump there when a conversation opens, glide for new messages
  const lastConversationRef = useRef(null);
  useEffect(() => {
    const switched = lastConversationRef.current !== activeConnectionId;
    lastConversationRef.current = activeConnectionId;
    messagesEndRef.current?.scrollIntoView({ behavior: switched ? "auto" : "smooth", block: "end" });
  }, [messages, activeConnectionId]);

  const activeConnection = connections.find(
    (c) => (c.connection_id || c.id) === activeConnectionId
  );

  // Oldest first, so the newest message sits at the bottom next to the reply box
  const connectionMessages = messages
    .filter((m) => (m.connection_id || m.connectionId) === activeConnectionId)
    .slice()
    .sort((a, b) => messageTime(a) - messageTime(b));

  const handleSend = async () => {
    if (!inputContent.trim()) return;
    if (!activeConnectionId) {
      message.warning("Choose a connection to send a message to");
      return;
    }

    try {
      await dispatch(
        sendBasicMessage({
          connectionId: activeConnectionId,
          content: inputContent.trim(),
        })
      ).unwrap();
      setInputContent("");
    } catch (err) {
      message.error(err?.message || "Your message could not be sent");
    }
  };

  const handleDeleteMessage = (msgId) => {
    dispatch(deleteBasicMessage(msgId));
    message.success("Message removed");
  };

  const handleRefresh = () => {
    dispatch(fetchBasicMessages());
    dispatch(fetchConnectionsList());
  };

  return (
    <DashboardLayout title="Messages">
      <div className={`messages-page-layout ${sidebarOpen ? "sidebar-open" : "sidebar-closed"}`}>
        {/* Left: Connection List */}
        <div className="messages-sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-hidden="true" />
        <div className="messages-connections-sidebar" id="messages-conversations" aria-hidden={!sidebarOpen}>
          <div className="messages-sidebar-header">
            <span>Conversations</span>
            <Button
              type="text"
              icon={<SyncOutlined />}
              size="small"
              onClick={handleRefresh}
              style={{ float: "right" }}
            />
          </div>
          <div className="messages-connections-list">
            {connections.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="You have no connections yet"
                style={{ marginTop: 40 }}
              />
            ) : (
              connections.map((c) => {
                const connId = c.connection_id || c.id;
                const isActive = connId === activeConnectionId;
                const isOnline = c.state === "active" || c.rfc_0023_state === "completed";
                return (
                  <div
                    key={connId}
                    className={`messages-connection-item ${isActive ? "active" : ""}`}
                    onClick={() => chooseConversation(connId)}
                  >
                    <Avatar
                      icon={<UserOutlined />}
                      style={{
                        backgroundColor: isActive ? "var(--primary-color)" : "var(--text-muted)",
                      }}
                    />
                    <div className="messages-connection-info">
                      <div className="messages-connection-name">
                        {c.their_label || c.alias || `Conn ${String(connId).slice(0, 8)}`}
                      </div>
                      <div className="messages-connection-state">
                        <Tag color={isOnline ? "green" : "orange"}>
                          {c.state || "unknown"}
                        </Tag>
                        {/* Same name on several connections (one per wallet install or QR scan):
                            the date and the end of the ID tell them apart. */}
                        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                          {c.created_at ? new Date(c.created_at).toLocaleDateString() : ""}
                          {(c.their_did || connId) ? ` · …${String(c.their_did || connId).slice(-6)}` : ""}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Chat Thread */}
        <div className="messages-chat-area">
          {activeConnection ? (
            <>
              <div className="messages-chat-header">
                <Button
                  type="text"
                  className="messages-sidebar-toggle"
                  icon={sidebarOpen ? <MenuFoldOutlined /> : <MenuUnfoldOutlined />}
                  onClick={() => setSidebarOpen((o) => !o)}
                  aria-expanded={sidebarOpen}
                  aria-controls="messages-conversations"
                  aria-label={sidebarOpen ? "Hide conversations" : "Show conversations"}
                />
                <div className="messages-chat-header-title">
                  {activeConnection.their_label ||
                    activeConnection.alias ||
                    `Connection: ${activeConnectionId}`}
                </div>
                <div>
                  <Tag color="blue">{activeConnection.state || "active"}</Tag>
                </div>
              </div>

              <div className="messages-chat-history">
                {connectionMessages.length === 0 ? (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="No messages yet"
                    style={{ margin: "auto" }}
                  />
                ) : (
                  connectionMessages.map((msg) => {
                    const isOutgoing = isOwnMessage(msg);
                    const msgId = msg.id || msg.message_id;

                    return (
                      <div
                        key={msgId}
                        className={`messages-bubble-container ${
                          isOutgoing ? "outgoing" : "incoming"
                        }`}
                      >
                        <div
                          className={`messages-bubble ${
                            isOutgoing ? "outgoing" : "incoming"
                          }`}
                        >
                          {msg.content || msg.text}
                        </div>
                        <div className="messages-bubble-meta">
                          <span>
                            {msg.sent_time
                              ? new Date(msg.sent_time).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : "Just now"}
                          </span>
                          <Popconfirm
                            title="Delete this message?"
                            onConfirm={() => handleDeleteMessage(msgId)}
                            okText="Delete"
                            cancelText="No"
                          >
                            <Button
                              type="text"
                              size="small"
                              danger
                              icon={<DeleteOutlined />}
                              style={{ padding: 0, height: "auto" }}
                            />
                          </Popconfirm>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <div className="messages-chat-input-area">
                <Input.TextArea
                  value={inputContent}
                  onChange={(e) => setInputContent(e.target.value)}
                  placeholder="Type a message"
                  autoSize={{ minRows: 1, maxRows: 3 }}
                  onPressEnter={(e) => {
                    if (!e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                />
                <Button
                  type="primary"
                  icon={<SendOutlined />}
                  loading={sending}
                  onClick={handleSend}
                >
                  Send
                </Button>
              </div>
            </>
          ) : (
            <div className="messages-empty-chat">
              {!sidebarOpen && (
                <Button
                  className="messages-sidebar-toggle messages-sidebar-toggle-floating"
                  icon={<MenuUnfoldOutlined />}
                  onClick={() => setSidebarOpen(true)}
                  aria-expanded={false}
                  aria-controls="messages-conversations"
                >
                  Conversations
                </Button>
              )}
              <Empty
                icon={<MessageOutlined style={{ fontSize: 48, color: "var(--text-muted)" }} />}
                description="Choose a connection on the left to see your messages"
              />
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default MessagesPage;
