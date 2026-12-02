FROM node:22-alpine   
#get environment
WORKDIR /app
COPY package*.json ./
RUN npm ci    
#install dependencies
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build
COPY src/limiters/redis/scripts ./dist/limiters/redis/scripts
EXPOSE 3000
CMD ["npm","start"]