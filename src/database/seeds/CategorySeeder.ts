import Category from '@/database/entity/Category.entity'

export default class CategorySeeder {
  static readonly DEFAULT_CATEGORIES = [
    { code: 'flora', name: 'Flora' },
    { code: 'fauna', name: 'Fauna' },
    { code: 'landscape', name: 'Paisagem' },
  ] as const

  static async run(): Promise<void> {
    await Category.upsert([...CategorySeeder.DEFAULT_CATEGORIES], ['code'])
  }
}
