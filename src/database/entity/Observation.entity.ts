import { Column, Entity, ManyToOne, OneToOne } from 'typeorm'
import type { Relation } from 'typeorm'
import Base from './Base.entity'
import Category from './Category.entity'
import ImageFile from './ImageFile.entity'

export type ObservationStatus = 'queued' | 'processing' | 'ready' | 'failed'

@Entity({ name: 'observacao' })
export default class Observation extends Base {
  @Column({ type: 'varchar', length: 80 })
  title!: string
  @Column({ type: 'varchar', length: 5000 })
  description!: string

  @Column({ type: 'varchar', length: 255, nullable: true })
  location!: string | null
  @Column({ type: 'double precision', nullable: true })
  latitude!: number | null
  @Column({ type: 'double precision', nullable: true })
  longitude!: number | null
  @Column({ type: 'double precision', nullable: true })
  accuracy!: number | null

  @Column({ type: 'varchar', length: 20, default: 'queued' })
  status!: ObservationStatus
  @Column({ type: 'text', nullable: true })
  error!: string | null
  @Column({ type: 'integer', default: 1 })
  version!: number
  @Column({ type: 'integer', default: 1 })
  metadataRevision!: number

  @ManyToOne(() => Category, (cat) => cat.observations, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  category!: Relation<Category>
  @OneToOne(() => ImageFile, (img) => img.observation)
  imageFile!: Relation<ImageFile> | null

  @Column({ type: 'timestamptz' })
  observedAt!: Date
}
