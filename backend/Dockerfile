# Use official Node.js image (Node 22 LTS; Node 18 is end-of-life), pinned by digest
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33

# Set working directory
WORKDIR /app

# Install production dependencies reproducibly from the lockfile
COPY package*.json ./
RUN npm ci --omit=dev

# Copy the rest of the backend code
COPY . .

# Drop root privileges for the runtime
USER node

# Expose the port used by the Express server
EXPOSE 5000

# Start the backend server
CMD ["node", "server.js"]
