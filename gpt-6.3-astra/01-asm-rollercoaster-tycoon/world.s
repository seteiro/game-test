.include "shared.s"
// A stable painter list for each ground scanline. Far objects are visited first.
// Record layout: next pointer, X, Y, kind, auxiliary.
.zerofill __DATA,__bss,heads,5120,4
.zerofill __DATA,__bss,actors,65536,4
.zerofill __DATA,__bss,freeobj,8,3
.const
.globl grass
grass:
.long 0xff75ae43,0xff8cc24d,0xff7cb346,0xff92c650
.text
.p2align 2
.globl queue
queue:
 cmp w0,#640
 b.hs 1f
 adrL x5,heads
 adrL x6,freeobj
 ldr x7,[x6]
 ldr x8,[x5,x0,lsl #3]
 str x7,[x5,x0,lsl #3]
 str x8,[x7]
 stp w1,w2,[x7,#8]
 stp w3,w4,[x7,#16]
 add x7,x7,#32
 str x7,[x6]
1: ret

// Strong integer hash keeps neighbouring tree silhouettes independent.
.globl hash
hash:
 mov w6,#0x79b9
 movk w6,#0x9e37,lsl #16
 mul w0,w0,w6
 eor w0,w0,w0,lsr #15
 mul w0,w0,w6
 eor w0,w0,w0,lsr #16
 ret

.globl render
render:
 save
 adrL x0,heads
 mov w1,#320
1:
 stp xzr,xzr,[x0],#16
 subs w1,w1,#1
 b.gt 1b
 adrL x0,actors
 adrL x1,freeobj
 str x0,[x1]
 mov w0,#0
 mov w1,#0
 mov w2,#W
 mov w3,#H
 color w4,0x87ba4d
 bl rect
 bl landscape
 bl scenery
 bl cast_guests
 bl cast_ride
 mov w21,#0
 adrL x22,heads
Lbucket:
 ldr x23,[x22,x21,lsl #3]
Lobject:
 cbz x23,Ladvance
 ldp w19,w20,[x23,#8]
 ldp w0,w1,[x23,#16]
 cbnz w0,1f
 bl tree
 b 8f
1:
 cmp w0,#1
 b.ne 2f
 bl visitor
 b 8f
2:
 cmp w0,#2
 b.ne 3f
 bl rail
 b 8f
3:
 cmp w0,#3
 b.ne 4f
 bl car
 b 8f
4:
 bl landmark
8:
 ldr x23,[x23]
 b Lobject
Ladvance:
 add w21,w21,#1
 cmp w21,#640
 b.lo Lbucket
 bl effects
 bl camera
 bl hud
 restore

.globl paving
paving:
 save
 at 0,3
 color w4,0x927048
 bl tile
 at 0,1
 color w4,0xffedaf
 bl tile
 at 0,0
 color w4,0xe8b778
 bl tile
 wire -19,0,-1,9,0xd19a61
 wire -18,-1,0,8,0xffda92
 wire -12,-5,11,6,0xd29a61
 wire -11,-6,12,5,0xffda92
 wire -5,-8,17,3,0xd29a61
 wire -4,-9,18,2,0xffda92
 wire -11,5,10,-6,0xd7a569
 wire -3,9,19,-2,0xd7a569
 wire -18,1,3,-10,0xd7a569
 restore

