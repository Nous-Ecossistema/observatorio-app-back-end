declare global {
  namespace NodeJS {
    interface ProcessEnv {
      ARGON_TOKEN: string
      JWT_SECRET: string
      JWT_EXPIRES_IN?: string
      REFRESH_TOKEN_EXPIRES_IN_DAYS?: string
      NODE_ENV?: string
      COOKIE_SECURE?: string
      DB_PATH?: string
      TYPEORM_LOGGING?: string
      DEV_ADMIN_NAME?: string
      DEV_ADMIN_USERNAME?: string
      DEV_ADMIN_EMAIL?: string
      DEV_ADMIN_PASSWORD?: string
    }
  }
}

export {}
