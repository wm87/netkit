import type { Plan } from "./plan.ts";
export const example: Plan = {
  version: 1,
  nets: [
    {
      id: "office",
      site: "Berlin",
      name: "Büro",
      cidr: "192.168.10.0/24",
      gateway: "192.168.10.1",
      dns: "192.168.10.2",
      vlan: "12",
      hosts: [
        {
          ip: "192.168.10.2",
          name: "DNS",
          mac: "02:10:00:00:00:02",
          status: "static",
        },
        {
          ip: "192.168.10.20",
          name: "Drucker",
          mac: "02:10:00:00:00:20",
          status: "dhcp",
        },
      ],
      pools: [
        {
          first: "192.168.10.10",
          last: "192.168.10.30",
          lease: 1440,
          exclude: "192.168.10.14-192.168.10.16",
        },
      ],
    },
    {
      id: "lab",
      site: "Berlin",
      name: "Labor",
      cidr: "2001:db8:14::/64",
      gateway: "2001:db8:14::1",
      dns: "",
      vlan: "14",
      hosts: [],
      pools: [],
    },
    {
      id: "guest",
      site: "Hamburg",
      name: "Gäste",
      cidr: "10.3.0.0/24",
      gateway: "10.3.0.1",
      dns: "",
      vlan: "30",
      hosts: [],
      pools: [
        { first: "10.3.0.10", last: "10.3.0.250", lease: 120, exclude: "" },
      ],
    },
  ],
};
