const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { WebSocketServer } = require('ws');
const path = require('path');

const app = express();
const PORT = 3000;

// Servir archivos estáticos (HTML/JS)
app.use(express.static(path.join(__dirname, 'public')));

// Iniciar servidor HTTP
const server = app.listen(PORT, () => {
    console.log(`Servidor en ejecución en http://localhost:${PORT}`);
});

// Servidor WebSocket
const wss = new WebSocketServer({ server });

// Guardar las sesiones activas { uuid: [ws1, ws2] }
const sessions = {};

wss.on('connection', (ws) => {
    let currentRoom = null;

    ws.on('message', (message) => {
        const data = JSON.parse(message);

        switch (data.type) {
            case 'CREATE_ROOM':
                const roomID = uuidv4();
                sessions[roomID] = [ws];
                currentRoom = roomID;
                ws.send(JSON.stringify({ type: 'ROOM_CREATED', roomID }));
                break;

            case 'JOIN_ROOM':
                const targetRoom = data.roomID;
                if (sessions[targetRoom] && sessions[targetRoom].length < 2) {
                    sessions[targetRoom].push(ws);
                    currentRoom = targetRoom;
                    ws.send(JSON.stringify({ type: 'ROOM_JOINED', roomID: targetRoom }));
                    
                    // Notificar al primer usuario que alguien se conectó para iniciar WebRTC
                    sessions[targetRoom][0].send(JSON.stringify({ type: 'PEER_CONNECTED' }));
                } else {
                    ws.send(JSON.stringify({ type: 'ERROR', message: 'Sala llena o no existe' }));
                }
                break;

            case 'SIGNAL':
                // Reenviar mensajes de WebRTC (ofertas, respuestas, candidates) al otro par
                if (currentRoom && sessions[currentRoom]) {
                    sessions[currentRoom].forEach((client) => {
                        if (client !== ws && client.readyState === ws.OPEN) {
                            client.send(JSON.stringify({ type: 'SIGNAL', signal: data.signal }));
                        }
                    });
                }
                break;
        }
    });

    ws.on('close', () => {
        if (currentRoom && sessions[currentRoom]) {
            sessions[currentRoom] = sessions[currentRoom].filter(client => client !== ws);
            if (sessions[currentRoom].length === 0) delete sessions[currentRoom];
        }
    });
});