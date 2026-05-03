const { Server } = require('socket.io');

let io;

const initializeSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.SOCKET_CORS_ORIGIN || '*',
      methods: ['GET', 'POST'],
    },
  });

  io.on('connection', (socket) => {
    socket.on('join_child_room', (childId) => {
      if (!childId) {
        return;
      }

      const roomName = `child_${childId}_room`;
      socket.join(roomName);
    });
  });

  return io;
};

const emitToChildRoom = (childId, eventName, payload) => {
  if (!io) {
    throw new Error('Socket.io has not been initialized.');
  }

  const roomName = `child_${childId}_room`;
  io.to(roomName).emit(eventName, payload);
};

module.exports = {
  initializeSocket,
  emitToChildRoom,
};
