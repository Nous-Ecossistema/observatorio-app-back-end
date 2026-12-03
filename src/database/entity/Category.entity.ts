import { Column, Entity, OneToMany } from 'typeorm'
import type { Relation } from 'typeorm'
import Base from './Base.entity'
import Observation from './Observation.entity'

@Entity({ name: 'categoria' })
export default class Category extends Base {
  @Column({ type: 'varchar', length: 64, unique: true })
  code!: string
  @Column({ type: 'varchar', length: 120, unique: true })
  name!: string

  @OneToMany(() => Observation, (obs) => obs.category)
  observations!: Relation<Observation>[]
}
