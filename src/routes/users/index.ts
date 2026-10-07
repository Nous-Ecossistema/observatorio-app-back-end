import { Method } from "@asterflow/router";
import User from "../../database/entity/User.entry";
import { Auth } from "../../helpers/auth";
import { Role } from "../../plugins/auth/roles";
import "../../plugins/auth";

export default Method
  .create(Method.GET)
  .role(Role.Admin)
  .handler(async ({ middleware, response }) => {
    if (middleware.user.role !== Role.Admin) {
      return response.forbidden({ message: 'Permissão insuficiente' })
    }

    const users = await User.find()

    Auth.secureHeaders(response)

    return response.success({
      message: 'sucess',
      data: users.map(({ password: _password, ...user }) => user),
    })
  })
