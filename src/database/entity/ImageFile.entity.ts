import { Column, Entity, JoinColumn, OneToOne } from 'typeorm'
import type { Relation } from 'typeorm'
import Base from './Base.entity'
import Observation from './Observation.entity'

@Entity({ name: 'arquivo_imagem' })
export default class ImageFile extends Base {
  @Column({ type: 'varchar', length: 63 })
  bucket!: string
  @Column({ type: 'varchar', length: 512, unique: true })
  objectKey!: string
  @Column({ type: 'varchar', length: 512, unique: true, nullable: true })
  processedKey!: string | null
  @Column({ type: 'varchar', length: 512, unique: true, nullable: true })
  thumbnailKey!: string | null

  @Column({ type: 'varchar', length: 100 })
  mimeType!: string
  @Column({ type: 'integer' })
  sizeBytes!: number
  @Column({ type: 'integer', nullable: true })
  width!: number | null
  @Column({ type: 'integer', nullable: true })
  height!: number | null

  @OneToOne(() => Observation, (obs) => obs.imageFile, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn()
  observation!: Relation<Observation>
}
