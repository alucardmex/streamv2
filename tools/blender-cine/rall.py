import bpy
bpy.ops.wm.open_mainfile(filepath='/home/claude/blend/airdrop.blend')
sc = bpy.context.scene
sc.render.filepath = '/home/claude/blend/frames/f_'
sc.render.use_overwrite = False
sc.render.use_placeholder = True
bpy.ops.render.render(animation=True)
print('DONE')
